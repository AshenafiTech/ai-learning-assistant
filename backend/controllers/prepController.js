import Document from '../models/Document.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import PrepReport from '../models/PrepReport.js';
import { TRACKS, getTrack, pick, languageOf, trackLanguages } from '../prep/index.js';
import { chunkText } from '../utils/textChunker.js';
import { httpError } from '../utils/httpError.js';
import { computeStreak, dayKey, isValidTimezone } from '../utils/day.js';

// Mastery per skill, as on Khan Academy: how well the student has answered it lately
export const LEVEL_POINTS = { not_started: 0, attempted: 0.25, familiar: 0.5, proficient: 0.8, mastered: 1 };
const RECENT = 6;
const WORDS = {
    practice: { en: 'Practice', am: 'ልምምድ' },
    mock: { en: 'Mock exam', am: 'የሙከራ ፈተና' },
};
const REASONS = ['wrong_answer', 'unclear', 'translation', 'other'];

const isId = (value) => /^[0-9a-fA-F]{24}$/.test(String(value));

const findTrack = (id) => {
    const track = getTrack(id);
    if (!track) throw httpError(404, 'Exam prep track not found');
    return track;
};

const shuffle = (items) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
};

/** The track's explanations as study text, so AI chat and "explain my mistake" stay on our content. */
const studyText = (track, lang) =>
    track.units
        .map((unit) => {
            const lines = track.questions.filter((q) => q.unit === unit.id).map((q) => pick(q.explanation, lang));
            return `## ${pick(unit.title, lang)}\n\n${lines.join('\n\n')}`;
        })
        .join('\n\n');

/** The user's hidden document for a track: it holds the track's quizzes and decks. */
const ensureTrackDocument = async (user, track) => {
    const existing = await Document.findOne({ userId: user._id, prepTrack: track.id });
    if (existing) return existing;
    const lang = languageOf(user.language);
    const text = studyText(track, lang);
    try {
        return await Document.create({
            userId: user._id,
            title: pick(track.title, lang),
            fileName: `${track.id}.prep`,
            filePath: `prep:${track.id}`,
            fileSize: Buffer.byteLength(text),
            extractedText: text,
            chunks: chunkText(text, 500, 50),
            status: 'ready',
            sourceType: 'prep',
            prepTrack: track.id,
        });
    } catch (error) {
        if (error?.code !== 11000) throw error;
        // A parallel request made it first
        return Document.findOne({ userId: user._id, prepTrack: track.id });
    }
};

/** Every graded answer the user has given in this track, oldest first, plus their quizzes and attempts. */
const answerHistory = async (userId, trackId) => {
    const quizzes = await Quiz.find({ userId, 'prep.track': trackId })
        .select('prep questions.prepId questions.unit questions.skill')
        .lean();
    if (!quizzes.length) return { answers: [], quizzes, attempts: [] };
    const byQuiz = new Map(quizzes.map((q) => [String(q._id), q]));
    const attempts = await QuizAttempt.find({ userId, quizId: { $in: quizzes.map((q) => q._id) } })
        .select('quizId status score completedAt answers.questionIndex answers.response answers.grade answers.answeredAt')
        .lean();
    const answers = [];
    for (const attempt of attempts) {
        const quiz = byQuiz.get(String(attempt.quizId));
        for (const answer of attempt.answers) {
            const question = quiz?.questions[answer.questionIndex];
            // Questions left blank are graded incorrect on submit (they count in the score), but
            // they aren't answers: they don't count towards the daily goal, streak or mastery
            if (!answer.grade || !answer.response || !question?.prepId) continue;
            answers.push({
                prepId: question.prepId,
                unit: question.unit,
                skill: question.skill,
                correct: answer.grade === 'correct',
                at: answer.answeredAt || attempt.completedAt || new Date(),
            });
        }
    }
    answers.sort((a, b) => new Date(a.at) - new Date(b.at));
    return { answers, quizzes, attempts };
};

/** not_started → attempted → familiar → proficient → mastered, from the latest answers to a skill. */
export const skillLevel = (answers, skillSize) => {
    const recent = answers.slice(-RECENT);
    if (!recent.length) return 'not_started';
    const accuracy = recent.filter((a) => a.correct).length / recent.length;
    if (accuracy < 0.5) return 'attempted';
    if (accuracy < 0.75 || recent.length < 2) return 'familiar';
    const distinctCorrect = new Set(answers.filter((a) => a.correct).map((a) => a.prepId)).size;
    if (accuracy < 0.9 || distinctCorrect < Math.min(3, skillSize)) return 'proficient';
    return 'mastered';
};

/** Units with each skill's level, overall readiness and the unit to study next. */
const masteryOf = (track, answers, lang) => {
    const bySkill = new Map();
    for (const answer of answers) {
        if (!bySkill.has(answer.skill)) bySkill.set(answer.skill, []);
        bySkill.get(answer.skill).push(answer);
    }
    const units = track.units.map((unit) => {
        const skills = unit.skills.map((skill) => {
            const questionCount = track.questions.filter((q) => q.skill === skill.id).length;
            return {
                id: skill.id,
                title: pick(skill.title, lang),
                level: skillLevel(bySkill.get(skill.id) || [], questionCount),
                questionCount,
            };
        });
        return {
            id: unit.id,
            title: pick(unit.title, lang),
            skills,
            mastered: skills.filter((s) => s.level === 'mastered').length,
            questionCount: skills.reduce((sum, s) => sum + s.questionCount, 0),
        };
    });
    const allSkills = units.flatMap((u) => u.skills);
    // Readiness: skill levels weighted by how many questions each skill has in the bank
    const readiness = Math.round(
        (100 * allSkills.reduce((sum, s) => sum + LEVEL_POINTS[s.level] * s.questionCount, 0)) / track.questions.length
    );
    const nextUnit = units.find((u) => u.skills.some((s) => LEVEL_POINTS[s.level] < LEVEL_POINTS.proficient))?.id || null;
    return { units, readiness, nextUnit };
};

const quizQuestion = (q, lang) => ({
    type: 'mcq',
    question: pick(q.question, lang),
    options: shuffle(q.options.map((o) => pick(o, lang))),
    correctAnswer: pick(q.options[0], lang),
    explanation: pick(q.explanation, lang),
    difficulty: q.difficulty,
    image: q.image || undefined,
    unit: q.unit,
    skill: q.skill,
    prepId: q.id,
});

const createPrepQuiz = async (user, track, questions, prep, title) => {
    const lang = languageOf(user.language);
    const document = await ensureTrackDocument(user, track);
    return Quiz.create({
        userId: user._id,
        documentId: document._id,
        title,
        prep: { track: track.id, ...prep },
        questions: questions.map((q) => quizQuestion(q, lang)),
        totalQuestions: questions.length,
        userAnswers: [],
        score: 0,
    });
};

// @desc The exam prep tracks there are questions for (driving, and exit exams by department)
// @route GET /api/prep
// @access Private
export const listTracks = (req, res) => {
    const lang = languageOf(req.user.language);
    res.status(200).json({
        success: true,
        data: Object.values(TRACKS).map((track) => ({
            id: track.id,
            exam: track.exam,
            department: track.department || null,
            title: pick(track.title, lang),
            subtitle: pick(track.subtitle, lang),
            questionCount: track.questions.length,
            review: track.review,
        })),
    });
};

/** What the quiz player and results page need to know about a prep quiz's track. */
export const prepSummary = (quiz) => {
    if (!quiz.prep?.track) return null;
    const track = getTrack(quiz.prep.track);
    return {
        track: quiz.prep.track,
        kind: quiz.prep.kind,
        unit: quiz.prep.unit || null,
        exam: track?.exam || null,
        // Questions written only in English have nothing to report about translation
        languages: track ? trackLanguages(track) : ['en'],
        passMark: quiz.prep.kind === 'mock' ? track?.mock.passMark ?? null : null,
    };
};

// @desc Track home: units with mastery, readiness, today's goal, streak and mock exams
// @route GET /api/prep/:track
// @access Private
export const getTrackHome = async (req, res, next) => {
    try {
        const track = findTrack(req.params.track);
        const lang = languageOf(req.user.language);
        const timezone = isValidTimezone(req.user.timezone) ? req.user.timezone : 'UTC';
        const { answers, quizzes, attempts } = await answerHistory(req.user._id, track.id);
        const { units, readiness, nextUnit } = masteryOf(track, answers, lang);

        const today = dayKey(timezone);
        const days = answers.map((a) => dayKey(timezone, new Date(a.at)));
        const mockQuizIds = new Set(quizzes.filter((q) => q.prep?.kind === 'mock').map((q) => String(q._id)));
        const mockAttempts = attempts.filter((a) => mockQuizIds.has(String(a.quizId)));
        const completed = mockAttempts
            .filter((a) => a.status === 'completed')
            .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
        const inProgress = mockAttempts.find((a) => a.status === 'in_progress');

        res.status(200).json({
            success: true,
            data: {
                id: track.id,
                exam: track.exam,
                department: track.department || null,
                languages: trackLanguages(track),
                title: pick(track.title, lang),
                subtitle: pick(track.subtitle, lang),
                review: track.review,
                questionCount: track.questions.length,
                started: answers.length > 0,
                readiness,
                nextUnit,
                dailyGoal: track.dailyGoal,
                answeredToday: days.filter((d) => d === today).length,
                streak: computeStreak(days, timezone),
                units,
                mock: {
                    questions: Math.min(track.mock.questions, track.questions.length),
                    minutes: track.mock.minutes,
                    passMark: track.mock.passMark,
                    count: completed.length,
                    lastScore: completed[0]?.score ?? null,
                    last: completed[0] ? { quizId: completed[0].quizId, attemptId: completed[0]._id } : null,
                    inProgress: inProgress ? { quizId: inProgress.quizId, attemptId: inProgress._id } : null,
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc Start a practice session (instant feedback) on a unit, by default the one to study next
// @route POST /api/prep/:track/practice  { unit? }
// @access Private
export const startPractice = async (req, res, next) => {
    try {
        const track = findTrack(req.params.track);
        const lang = languageOf(req.user.language);
        const { answers } = await answerHistory(req.user._id, track.id);

        let unit = null;
        if (req.body?.unit) {
            unit = track.units.find((u) => u.id === String(req.body.unit));
            if (!unit) throw httpError(400, 'Unknown unit');
        } else {
            const { nextUnit, units } = masteryOf(track, answers, lang);
            // Everything proficient: practise the unit with the lowest mastery
            const weakest = [...units].sort(
                (a, b) =>
                    a.skills.reduce((s, k) => s + LEVEL_POINTS[k.level], 0) / a.skills.length -
                    b.skills.reduce((s, k) => s + LEVEL_POINTS[k.level], 0) / b.skills.length
            )[0];
            unit = track.units.find((u) => u.id === (nextUnit || weakest.id));
        }

        // Questions never answered first, then ones last answered wrong, then the least recently seen
        const latest = new Map();
        for (const answer of answers) latest.set(answer.prepId, answer);
        const rank = (q) => {
            const last = latest.get(q.id);
            if (!last) return [0, Math.random()];
            if (!last.correct) return [1, Math.random()];
            return [2, new Date(last.at).getTime()];
        };
        const chosen = track.questions
            .filter((q) => q.unit === unit.id)
            .map((q) => ({ q, r: rank(q) }))
            .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1])
            .slice(0, track.practiceSize)
            .map(({ q }) => q);

        const quiz = await createPrepQuiz(
            req.user,
            track,
            shuffle(chosen),
            { kind: 'practice', unit: unit.id },
            `${pick(unit.title, lang)} · ${pick(WORDS.practice, lang)}`
        );
        const attempt = await QuizAttempt.create({
            userId: req.user._id,
            quizId: quiz._id,
            documentId: quiz.documentId,
            mode: 'practice',
            totalQuestions: quiz.questions.length,
        });
        res.status(201).json({ success: true, data: { quizId: quiz._id, attemptId: attempt._id } });
    } catch (error) {
        next(error);
    }
};

/** How many questions each unit gets in a mock: in proportion to the bank, at least one each. */
export const mockAllocation = (track, total) => {
    const counts = track.units.map((u) => ({ id: u.id, size: track.questions.filter((q) => q.unit === u.id).length }));
    const exact = counts.map((c) => ({ ...c, share: (c.size / track.questions.length) * total }));
    const alloc = exact.map((c) => ({ ...c, n: Math.max(1, Math.min(c.size, Math.floor(c.share))) }));
    let left = total - alloc.reduce((sum, c) => sum + c.n, 0);
    for (const c of [...alloc].sort((a, b) => (b.share % 1) - (a.share % 1))) {
        if (left <= 0) break;
        if (c.n < c.size) {
            c.n += 1;
            left -= 1;
        }
    }
    return new Map(alloc.map((c) => [c.id, c.n]));
};

// @desc Start a timed mock exam covering every unit, or resume the unfinished one
// @route POST /api/prep/:track/mock
// @access Private
export const startMock = async (req, res, next) => {
    try {
        const track = findTrack(req.params.track);
        const lang = languageOf(req.user.language);
        const mocks = await Quiz.find({ userId: req.user._id, 'prep.track': track.id, 'prep.kind': 'mock' }).select('_id').lean();
        if (mocks.length) {
            const open = await QuizAttempt.findOne({
                userId: req.user._id,
                quizId: { $in: mocks.map((m) => m._id) },
                status: 'in_progress',
            }).lean();
            if (open) {
                return res.status(200).json({ success: true, data: { quizId: open.quizId, attemptId: open._id, resumed: true } });
            }
        }

        const total = Math.min(track.mock.questions, track.questions.length);
        const allocation = mockAllocation(track, total);
        const chosen = track.units.flatMap((unit) =>
            shuffle(track.questions.filter((q) => q.unit === unit.id)).slice(0, allocation.get(unit.id))
        );

        const quiz = await createPrepQuiz(
            req.user,
            track,
            shuffle(chosen),
            { kind: 'mock', unit: null },
            `${pick(WORDS.mock, lang)} ${mocks.length + 1}`
        );
        const attempt = await QuizAttempt.create({
            userId: req.user._id,
            quizId: quiz._id,
            documentId: quiz.documentId,
            mode: 'exam',
            timeLimitSec: track.mock.minutes * 60,
            totalQuestions: quiz.questions.length,
        });
        res.status(201).json({ success: true, data: { quizId: quiz._id, attemptId: attempt._id, resumed: false } });
    } catch (error) {
        next(error);
    }
};

// @desc Report a problem with a question (wrong answer, unclear, translation)
// @route POST /api/prep/:track/report  { quizId, questionIndex, reason, note? }
// @access Private
export const reportQuestion = async (req, res, next) => {
    try {
        const track = findTrack(req.params.track);
        const { quizId, questionIndex, reason, note } = req.body || {};
        if (!REASONS.includes(reason)) throw httpError(400, 'Choose what is wrong with the question');
        if (!isId(quizId)) throw httpError(404, 'Question not found');
        const quiz = await Quiz.findOne({ _id: quizId, userId: req.user._id, 'prep.track': track.id })
            .select('questions.prepId')
            .lean();
        const question = quiz?.questions[Number(questionIndex)];
        if (!question?.prepId) throw httpError(404, 'Question not found');

        // One open report per student and question: reporting again updates it
        await PrepReport.findOneAndUpdate(
            { userId: req.user._id, track: track.id, questionId: question.prepId, status: 'open' },
            { $set: { reason, note: String(note || '').slice(0, 500), language: languageOf(req.user.language) } },
            { upsert: true, setDefaultsOnInsert: true }
        );
        res.status(201).json({ success: true, message: 'Thanks. We will check this question.' });
    } catch (error) {
        next(error);
    }
};

/** Per-unit results of a completed prep attempt, for the results page. */
export const unitBreakdown = (quiz, attempt, language) => {
    const track = getTrack(quiz.prep?.track);
    if (!track || attempt.status !== 'completed') return null;
    const lang = languageOf(language);
    const graded = new Map(attempt.answers.map((a) => [a.questionIndex, a.grade]));
    return track.units
        .map((unit) => {
            const indexes = quiz.questions.map((q, i) => (q.unit === unit.id ? i : -1)).filter((i) => i >= 0);
            return {
                id: unit.id,
                title: pick(unit.title, lang),
                total: indexes.length,
                correct: indexes.filter((i) => graded.get(i) === 'correct').length,
            };
        })
        .filter((u) => u.total > 0);
};
