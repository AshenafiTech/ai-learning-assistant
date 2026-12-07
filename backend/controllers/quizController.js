import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import Flashcard from '../models/Flashcard.js';
import Document from '../models/Document.js';
import * as aiService from '../utils/aiService.js';
import { chargeQuota } from '../middleware/quota.js';
import { autoGradeShort, gradeChoice, isObjective, POINTS } from '../utils/quizGrading.js';
import { getChunks } from '../utils/documentText.js';
import { selectContext } from '../utils/textChunker.js';
import { citedSources, toSources } from '../utils/citations.js';
import { httpError } from '../utils/httpError.js';

const MAX_RESPONSE_CHARS = 2000;
const DEADLINE_GRACE_MS = 30 * 1000; // network delay after the timer ends
import { unitBreakdown } from './prepController.js';

const isId = (value) => /^[0-9a-fA-F]{24}$/.test(String(value));

// Remove answers and explanations so they can't be read before an attempt is graded
const withoutAnswers = (quiz) => ({
    ...quiz,
    questions: (quiz.questions || []).map(({ correctAnswer, explanation, ...question }) => question),
});

const findQuiz = async (quizId, userId) => {
    if (!isId(quizId)) throw httpError(404, 'Quiz not found');
    const quiz = await Quiz.findOne({ _id: quizId, userId });
    if (!quiz) throw httpError(404, 'Quiz not found');
    return quiz;
};

const findAttempt = async (attemptId, userId) => {
    if (!isId(attemptId)) throw httpError(404, 'Attempt not found');
    const attempt = await QuizAttempt.findOne({ _id: attemptId, userId });
    if (!attempt) throw httpError(404, 'Attempt not found');
    return attempt;
};

/**
 * Older quizzes were completed once, with answers stored on the quiz. Turn that into an attempt the
 * first time the quiz is looked at, so history, retakes and weak spots include it.
 */
const migrateLegacyResult = async (quiz) => {
    if (!quiz.completedAt || quiz.attemptCount > 0) return;
    if (await QuizAttempt.exists({ quizId: quiz._id })) return;
    const answers = (quiz.userAnswers || []).map((a) => {
        const grade = a.isCorrect ? 'correct' : 'incorrect';
        return { questionIndex: a.questionIndex, response: a.selectedAnswer || '', grade, points: POINTS[grade], gradedBy: 'exact', answeredAt: a.answeredAt };
    });
    await QuizAttempt.create({
        userId: quiz.userId,
        quizId: quiz._id,
        documentId: quiz.documentId,
        mode: 'exam',
        status: 'completed',
        answers,
        totalQuestions: quiz.questions.length,
        points: answers.reduce((sum, a) => sum + a.points, 0),
        score: quiz.score,
        startedAt: quiz.createdAt,
        completedAt: quiz.completedAt,
    });
    await Quiz.updateOne({ _id: quiz._id }, { $set: { attemptCount: 1, bestScore: quiz.score } });
};

/** Quiz list entries with attempt info (best score, attempts, an unfinished attempt to resume). */
const withAttemptInfo = async (userId, quizzes) => {
    await Promise.all(quizzes.filter((q) => q.completedAt && !q.attemptCount).map(migrateLegacyResult));
    const inProgress = await QuizAttempt.find({ userId, status: 'in_progress', quizId: { $in: quizzes.map((q) => q._id) } })
        .select('quizId mode answers.questionIndex startedAt timeLimitSec')
        .lean();
    const byQuiz = new Map(inProgress.map((a) => [String(a.quizId), a]));
    return quizzes.map((quiz) => {
        const attempt = byQuiz.get(String(quiz._id));
        const { userAnswers, ...rest } = withoutAnswers(quiz);
        return {
            ...rest,
            attemptCount: quiz.attemptCount || (quiz.completedAt ? 1 : 0),
            bestScore: quiz.bestScore ?? (quiz.completedAt ? quiz.score : null),
            inProgress: attempt
                ? { attemptId: attempt._id, mode: attempt.mode, answered: attempt.answers.length, startedAt: attempt.startedAt }
                : null,
        };
    });
};

// What the student may see of an attempt: answers, and for graded questions the correct answer
const attemptView = (attempt, quiz, language) => {
    const graded = new Map(attempt.answers.filter((a) => a.grade).map((a) => [a.questionIndex, a]));
    const reveal = attempt.status === 'completed';
    return {
        _id: attempt._id,
        quizId: attempt.quizId,
        documentId: attempt.documentId,
        mode: attempt.mode,
        status: attempt.status,
        timeLimitSec: attempt.timeLimitSec,
        // Lets the client correct its timer for a wrong device clock
        serverNow: new Date(),
        deadline: attempt.timeLimitSec ? new Date(attempt.startedAt.getTime() + attempt.timeLimitSec * 1000) : null,
        startedAt: attempt.startedAt,
        completedAt: attempt.completedAt,
        durationMs: attempt.durationMs,
        totalQuestions: attempt.totalQuestions,
        points: attempt.points,
        score: attempt.score,
        // Exam prep: which track it belongs to, and once completed how each unit went
        prep: quiz.prep?.track ? { track: quiz.prep.track, kind: quiz.prep.kind, unit: quiz.prep.unit || null } : null,
        units: quiz.prep?.track ? unitBreakdown(quiz, attempt, language) : null,
        answers: attempt.answers.map((a) => ({
            questionIndex: a.questionIndex,
            response: a.response,
            grade: a.grade,
            points: a.points,
            feedback: a.feedback,
            gradedBy: a.gradedBy,
            aiExplanation: a.aiExplanation || null,
        })),
        questions: quiz.questions.map((q, index) => {
            const show = reveal || graded.has(index);
            return {
                index,
                type: q.type || 'mcq',
                question: q.question,
                options: q.options,
                difficulty: q.difficulty,
                ...(q.image ? { image: q.image } : {}),
                ...(q.unit ? { unit: q.unit } : {}),
                ...(show ? { correctAnswer: q.correctAnswer, explanation: q.explanation, page: q.page ?? null } : {}),
            };
        }),
    };
};

/**
 * Grade short answers with AI in one call (charging one chat unit), falling back to automatic
 * grading when the AI or the quota isn't available, so grading never blocks a submission.
 */
const gradeShortWithAi = async (user, items) => {
    const charge = await chargeQuota(user, 'chat');
    if (!charge.ok) return items.map(({ question, response }) => autoGradeShort(question, response));
    try {
        const results = await aiService.gradeShortAnswers(
            items.map(({ question, response }) => ({ question: question.question, reference: question.correctAnswer, response })),
            { language: user.language }
        );
        return items.map(({ question, response }, i) => {
            const result = results[i];
            if (!result) return autoGradeShort(question, response);
            return { grade: result.grade, points: POINTS[result.grade], feedback: result.feedback, gradedBy: 'ai' };
        });
    } catch (error) {
        charge.refund();
        console.error('Short answer grading failed, using automatic grading:', error.message);
        return items.map(({ question, response }) => autoGradeShort(question, response));
    }
};

/** Grade every ungraded answer (and unanswered questions as incorrect), then complete the attempt. */
const finishAttempt = async (attempt, quiz, user) => {
    const answers = new Map(attempt.answers.map((a) => [a.questionIndex, a]));
    const shortToGrade = [];

    quiz.questions.forEach((question, index) => {
        const answer = answers.get(index);
        if (!answer) {
            attempt.answers.push({ questionIndex: index, response: '', grade: 'incorrect', points: 0, gradedBy: 'exact' });
            return;
        }
        if (answer.grade) return;
        if (!answer.response.trim()) {
            Object.assign(answer, { grade: 'incorrect', points: 0, gradedBy: isObjective(question) ? 'exact' : 'auto' });
        } else if (isObjective(question)) {
            Object.assign(answer, gradeChoice(question, answer.response));
        } else {
            shortToGrade.push({ answer, question, response: answer.response });
        }
    });

    if (shortToGrade.length) {
        const results = await gradeShortWithAi(user, shortToGrade);
        shortToGrade.forEach(({ answer }, i) => Object.assign(answer, results[i]));
    }

    attempt.answers.sort((a, b) => a.questionIndex - b.questionIndex);
    const points = attempt.answers.reduce((sum, a) => sum + (a.points || 0), 0);
    const score = attempt.totalQuestions > 0 ? Math.round((points / attempt.totalQuestions) * 100) : 0;
    attempt.points = points;
    attempt.score = score;
    attempt.status = 'completed';
    attempt.completedAt = new Date();
    attempt.durationMs = attempt.completedAt - attempt.startedAt;
    await attempt.save();

    // The quiz mirrors its latest result (lists, dashboard, older clients)
    quiz.score = score;
    quiz.completedAt = attempt.completedAt;
    quiz.userAnswers = attempt.answers.map((a) => ({
        questionIndex: a.questionIndex,
        selectedAnswer: a.response || '',
        isCorrect: a.grade === 'correct',
        answeredAt: a.answeredAt,
    }));
    quiz.attemptCount = (quiz.attemptCount || 0) + 1;
    quiz.bestScore = Math.max(quiz.bestScore ?? 0, score);
    await quiz.save();
    return attempt;
};

// @desc Get all of the user's quizzes (newest first), without answers
// @route GET /api/quizzes
// @access Private
export const getAllQuizzes = async (req, res, next) => {
    try {
        const quizzes = await Quiz.find({ userId: req.user._id, 'prep.track': { $exists: false } })
            .populate('documentId', 'title')
            .sort({ createdAt: -1 })
            .lean();
        const data = await withAttemptInfo(req.user._id, quizzes);
        res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
};

// @desc Get all quizzes for a document
// @route GET /api/quizzes/:documentId
// @access Private
export const getQuizzes = async (req, res, next) => {
    try {
        if (!isId(req.params.documentId)) throw httpError(404, 'Document not found');
        const quizzes = await Quiz.find({ userId: req.user._id, documentId: req.params.documentId })
            .populate('documentId', 'title fileName')
            .sort({ createdAt: -1 })
            .lean();
        const data = await withAttemptInfo(req.user._id, quizzes);
        res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
};

// @desc Get a single quiz (questions without answers, plus attempt info)
// @route GET /api/quizzes/quiz/:id
// @access Private
export const getQuizById = async (req, res, next) => {
    try {
        const quiz = await findQuiz(req.params.id, req.user._id);
        await quiz.populate('documentId', 'title sourceType');
        const [data] = await withAttemptInfo(req.user._id, [quiz.toObject()]);
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

// @desc Start an attempt, or resume the unfinished one
// @route POST /api/quizzes/:id/attempts  { mode: 'practice' | 'exam', timeLimitSec? }
// @access Private
export const startAttempt = async (req, res, next) => {
    try {
        const quiz = await findQuiz(req.params.id, req.user._id);
        await migrateLegacyResult(quiz);
        const mode = req.body.mode === 'practice' ? 'practice' : 'exam';
        const limit = parseInt(req.body.timeLimitSec, 10);
        const timeLimitSec = mode === 'exam' && Number.isFinite(limit) && limit > 0 ? Math.min(Math.max(limit, 60), 3 * 60 * 60) : null;

        let attempt = await QuizAttempt.findOne({ userId: req.user._id, quizId: quiz._id, status: 'in_progress' });
        let resumed = Boolean(attempt);
        if (attempt && !attempt.answers.length && (attempt.mode !== mode || attempt.timeLimitSec !== timeLimitSec)) {
            // Nothing answered yet: switch to the mode just chosen and restart the clock
            Object.assign(attempt, { mode, timeLimitSec, startedAt: new Date() });
            await attempt.save();
            resumed = false;
        }
        if (!attempt) {
            try {
                attempt = await QuizAttempt.create({
                    userId: req.user._id,
                    quizId: quiz._id,
                    documentId: quiz.documentId,
                    mode,
                    timeLimitSec,
                    totalQuestions: quiz.questions.length,
                });
            } catch (error) {
                if (error?.code !== 11000) throw error;
                attempt = await QuizAttempt.findOne({ userId: req.user._id, quizId: quiz._id, status: 'in_progress' });
                resumed = true;
            }
        }

        const document = await Document.findOne({ _id: quiz.documentId, userId: req.user._id }).select('title sourceType').lean();
        res.status(resumed ? 200 : 201).json({
            success: true,
            data: { ...attemptView(attempt, quiz, req.user.language), title: quiz.title, document, resumed },
        });
    } catch (error) {
        next(error);
    }
};

// @desc An attempt: progress while in progress, full review once completed
// @route GET /api/quizzes/attempts/:attemptId
// @access Private
export const getAttempt = async (req, res, next) => {
    try {
        const attempt = await findAttempt(req.params.attemptId, req.user._id);
        const quiz = await Quiz.findOne({ _id: attempt.quizId, userId: req.user._id }).populate('documentId', 'title sourceType');
        if (!quiz) throw httpError(404, 'Quiz not found');
        res.status(200).json({
            success: true,
            data: { ...attemptView(attempt, quiz, req.user.language), title: quiz.title, document: quiz.documentId },
        });
    } catch (error) {
        next(error);
    }
};

// @desc Save an answer. Practice mode grades it at once and reveals the answer.
// @route PUT /api/quizzes/attempts/:attemptId/answers/:questionIndex  { response }
// @access Private
export const answerQuestion = async (req, res, next) => {
    try {
        const attempt = await findAttempt(req.params.attemptId, req.user._id);
        if (attempt.status !== 'in_progress') {
            throw Object.assign(httpError(409, 'This attempt is already finished'), { code: 'attempt_finished' });
        }
        if (attempt.timeLimitSec && Date.now() > attempt.startedAt.getTime() + attempt.timeLimitSec * 1000 + DEADLINE_GRACE_MS) {
            throw Object.assign(httpError(409, "Time's up: submit the quiz to see your results"), { code: 'deadline_passed' });
        }

        const quiz = await Quiz.findOne({ _id: attempt.quizId, userId: req.user._id });
        const index = parseInt(req.params.questionIndex, 10);
        const question = quiz?.questions[index];
        if (!question) throw httpError(400, 'Invalid question');
        const response = typeof req.body.response === 'string' ? req.body.response.trim() : '';
        if (response.length > MAX_RESPONSE_CHARS) throw httpError(400, `Answers can be up to ${MAX_RESPONSE_CHARS} characters`);
        if (isObjective(question) && response && !question.options.includes(response)) {
            throw httpError(400, 'Choose one of the options');
        }

        let answer = attempt.answers.find((a) => a.questionIndex === index);
        if (answer?.grade) throw Object.assign(httpError(409, 'This question was already answered'), { code: 'already_answered' });
        if (!answer) {
            attempt.answers.push({ questionIndex: index, response });
            answer = attempt.answers.at(-1);
        }
        answer.response = response;
        answer.answeredAt = new Date();

        if (attempt.mode === 'practice' && response) {
            const result = isObjective(question)
                ? gradeChoice(question, response)
                : (await gradeShortWithAi(req.user, [{ question, response }]))[0];
            Object.assign(answer, result);
        }
        await attempt.save();

        const saved = attempt.answers.find((a) => a.questionIndex === index);
        res.status(200).json({
            success: true,
            data: {
                questionIndex: index,
                response: saved.response,
                grade: saved.grade,
                points: saved.points,
                feedback: saved.feedback,
                gradedBy: saved.gradedBy,
                ...(saved.grade ? { correctAnswer: question.correctAnswer, explanation: question.explanation, page: question.page ?? null } : {}),
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc Finish an attempt: grade everything and return the results
// @route POST /api/quizzes/attempts/:attemptId/submit
// @access Private
export const submitAttempt = async (req, res, next) => {
    try {
        const attempt = await findAttempt(req.params.attemptId, req.user._id);
        const quiz = await Quiz.findOne({ _id: attempt.quizId, userId: req.user._id });
        if (!quiz) throw httpError(404, 'Quiz not found');
        if (attempt.status === 'in_progress') await finishAttempt(attempt, quiz, req.user);
        res.status(200).json({ success: true, data: { ...attemptView(attempt, quiz, req.user.language), title: quiz.title } });
    } catch (error) {
        next(error);
    }
};

// @desc Completed attempts of a quiz, newest first
// @route GET /api/quizzes/:id/attempts
// @access Private
export const listAttempts = async (req, res, next) => {
    try {
        const quiz = await findQuiz(req.params.id, req.user._id);
        await migrateLegacyResult(quiz);
        const attempts = await QuizAttempt.find({ userId: req.user._id, quizId: quiz._id, status: 'completed' })
            .sort({ completedAt: -1 })
            .select('mode score points totalQuestions startedAt completedAt durationMs timeLimitSec')
            .lean();
        res.status(200).json({ success: true, data: attempts });
    } catch (error) {
        next(error);
    }
};

// @desc "Explain my mistake": why an answer was wrong, citing the document's pages
// @route POST /api/quizzes/attempts/:attemptId/answers/:questionIndex/explain
// @access Private
export const explainAnswer = async (req, res, next) => {
    try {
        const attempt = await findAttempt(req.params.attemptId, req.user._id);
        const index = parseInt(req.params.questionIndex, 10);
        const answer = attempt.answers.find((a) => a.questionIndex === index);
        if (!answer?.grade) throw httpError(409, 'Answer the question first');
        if (answer.aiExplanation?.text) {
            return res.status(200).json({ success: true, data: answer.aiExplanation });
        }

        const quiz = await Quiz.findOne({ _id: attempt.quizId, userId: req.user._id });
        const question = quiz?.questions[index];
        if (!question) throw httpError(404, 'Question not found');
        const document = await Document.findOne({ _id: quiz.documentId, userId: req.user._id });

        const charge = await chargeQuota(req.user, 'chat');
        if (!charge.ok) throw Object.assign(httpError(charge.statusCode, charge.message), charge.extra || {});

        try {
            const query = `${question.question}\n${question.correctAnswer}\n${answer.response}`;
            const chunks = document ? getChunks(document) : [];
            // The question's own page first, then the best keyword matches
            const onPage = question.page ? chunks.filter((c) => c.pageNumber === question.page) : [];
            const matches = selectContext(chunks, query, { shortDocumentChars: 6000, budgetChars: 6000, maxChunks: 4 });
            const context = [...onPage, ...matches.filter((c) => !onPage.some((p) => p.chunkIndex === c.chunkIndex))].slice(0, 5);
            const sources = toSources(context.map((c) => ({ content: c.content, chunkIndex: c.chunkIndex, pageNumber: c.pageNumber })));

            const text = await aiService.explainMistake({
                question: question.question,
                correctAnswer: question.correctAnswer,
                response: answer.response,
                explanation: question.explanation,
                sources,
                title: document?.title || quiz.title,
                language: req.user.language,
            });
            answer.aiExplanation = { text, sources: citedSources(text, sources) };
            await attempt.save();
            res.status(200).json({ success: true, data: answer.aiExplanation });
        } catch (error) {
            charge.refund();
            throw error;
        }
    } catch (error) {
        next(error);
    }
};

// @desc Turn missed questions into flashcards (one deck per quiz, no duplicates)
// @route POST /api/quizzes/attempts/:attemptId/cards  { questionIndexes? }
// @access Private
export const cardsFromMistakes = async (req, res, next) => {
    try {
        const attempt = await findAttempt(req.params.attemptId, req.user._id);
        if (attempt.status !== 'completed') throw httpError(409, 'Finish the quiz first');
        const quiz = await Quiz.findOne({ _id: attempt.quizId, userId: req.user._id });
        if (!quiz) throw httpError(404, 'Quiz not found');

        const requested = Array.isArray(req.body.questionIndexes) ? new Set(req.body.questionIndexes.map(Number)) : null;
        const missed = attempt.answers
            .filter((a) => (requested ? requested.has(a.questionIndex) : a.grade !== 'correct'))
            .map((a) => quiz.questions[a.questionIndex])
            .filter(Boolean);
        if (!missed.length) throw httpError(400, 'No missed questions to turn into cards');

        let deck = await Flashcard.findOne({ userId: req.user._id, sourceQuizId: quiz._id });
        if (!deck) {
            deck = new Flashcard({
                userId: req.user._id,
                documentId: quiz.documentId,
                sourceQuizId: quiz._id,
                title: `${quiz.title}`.slice(0, 200),
                cards: [],
            });
        }
        // Same text with a different picture is a different card ("What does this sign mean?")
        const cardKey = (text, image) => `${text.trim()}\u0000${image || ''}`;
        const existing = new Set(deck.cards.map((c) => cardKey(c.question, c.image)));
        let added = 0;
        for (const question of missed) {
            const front = question.question.trim();
            const key = cardKey(front, question.image);
            if (existing.has(key)) continue;
            existing.add(key);
            deck.cards.push({
                question: front,
                answer: question.explanation ? `${question.correctAnswer}\n\n${question.explanation}` : question.correctAnswer,
                ...(question.image ? { image: question.image } : {}),
                difficulty: question.difficulty || 'medium',
            });
            added += 1;
        }
        await deck.save();
        res.status(added ? 201 : 200).json({ success: true, data: { deckId: deck._id, added, total: deck.cards.length } });
    } catch (error) {
        next(error);
    }
};

// @desc Submit all answers at once (older clients): a completed exam attempt
// @route POST /api/quizzes/:id/submit  { answers: [{ questionIndex, selectedAnswer }] }
// @access Private
export const submitQuiz = async (req, res, next) => {
    try {
        if (!Array.isArray(req.body.answers)) throw httpError(400, 'Answers must be an array');
        const quiz = await findQuiz(req.params.id, req.user._id);
        await migrateLegacyResult(quiz);

        await QuizAttempt.deleteMany({ userId: req.user._id, quizId: quiz._id, status: 'in_progress' });
        const attempt = new QuizAttempt({
            userId: req.user._id,
            quizId: quiz._id,
            documentId: quiz.documentId,
            mode: 'exam',
            totalQuestions: quiz.questions.length,
        });
        const seen = new Set();
        for (const { questionIndex, selectedAnswer } of req.body.answers) {
            if (!Number.isInteger(questionIndex) || !quiz.questions[questionIndex] || seen.has(questionIndex)) continue;
            seen.add(questionIndex);
            attempt.answers.push({ questionIndex, response: typeof selectedAnswer === 'string' ? selectedAnswer.slice(0, MAX_RESPONSE_CHARS) : '' });
        }
        await finishAttempt(attempt, quiz, req.user);

        res.status(200).json({
            success: true,
            data: {
                quizId: quiz._id,
                attemptId: attempt._id,
                score: attempt.score,
                correctCount: attempt.answers.filter((a) => a.grade === 'correct').length,
                totalQuestions: attempt.totalQuestions,
                percentage: attempt.score,
                userAnswers: quiz.userAnswers,
            },
            message: 'Quiz submitted successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Results of the latest completed attempt
// @route GET /api/quizzes/:id/results
// @access Private
export const getQuizResults = async (req, res, next) => {
    try {
        const quiz = await Quiz.findOne({ _id: isId(req.params.id) ? req.params.id : null, userId: req.user._id })
            .populate('documentId', 'title sourceType');
        if (!quiz) throw httpError(404, 'Quiz not found');
        await migrateLegacyResult(quiz);
        const attempt = await QuizAttempt.findOne({ userId: req.user._id, quizId: quiz._id, status: 'completed' })
            .sort({ completedAt: -1 });
        if (!attempt) throw httpError(400, 'Quiz has not been completed yet');

        const view = attemptView(attempt, quiz, req.user.language);
        res.status(200).json({
            success: true,
            data: {
                attemptId: attempt._id,
                quiz: {
                    id: quiz._id,
                    title: quiz.title,
                    document: quiz.documentId,
                    score: attempt.score,
                    totalQuestions: attempt.totalQuestions,
                    completedAt: attempt.completedAt,
                    attemptCount: quiz.attemptCount,
                    bestScore: quiz.bestScore,
                },
                results: view.questions.map((q) => {
                    const answer = view.answers.find((a) => a.questionIndex === q.index);
                    return {
                        questionIndex: q.index,
                        type: q.type,
                        question: q.question,
                        options: q.options,
                        correctAnswer: q.correctAnswer,
                        selectedAnswer: answer?.response || null,
                        isCorrect: answer?.grade === 'correct',
                        grade: answer?.grade || 'incorrect',
                        feedback: answer?.feedback || '',
                        explanation: q.explanation,
                        page: q.page,
                    };
                }),
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc Delete a quiz and its attempts
// @route DELETE /api/quizzes/:id
// @access Private
export const deleteQuiz = async (req, res, next) => {
    try {
        const quiz = await findQuiz(req.params.id, req.user._id);
        await Promise.all([
            quiz.deleteOne(),
            QuizAttempt.deleteMany({ userId: req.user._id, quizId: quiz._id }),
        ]);
        res.status(200).json({ success: true, message: 'Quiz deleted successfully' });
    } catch (error) {
        next(error);
    }
};
