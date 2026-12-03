import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { api, registerUser, createDocument, aiMock } from './helpers.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import Flashcard from '../models/Flashcard.js';
import { autoGradeShort } from '../utils/quizGrading.js';

let auth;
let documentId;

beforeEach(async () => {
    ({ auth } = await registerUser());
    ({ document: { _id: documentId } } = await createDocument(auth));
});

afterEach(() => {
    aiMock.fail = null;
});

const generate = (body = {}) =>
    api.post('/api/ai/generate-quiz').set(auth).send({ documentId, numQuestions: 3, types: ['mcq', 'truefalse', 'short'], ...body });
const start = (quizId, body = {}) => api.post(`/api/quizzes/${quizId}/attempts`).set(auth).send(body);
const answer = (attemptId, index, response) =>
    api.put(`/api/quizzes/attempts/${attemptId}/answers/${index}`).set(auth).send({ response });
const submit = (attemptId) => api.post(`/api/quizzes/attempts/${attemptId}/submit`).set(auth);
const chatUsed = async () => (await api.get('/api/usage').set(auth)).body.data.kinds.chat.used;

// Mock quiz (3 questions, types in order): 0 mcq (Alpha correct), 1 truefalse (False correct), 2 short
const SHORT_RIGHT = 'They share the memory of their process';

describe('quiz generation', () => {
    it('creates typed questions with pages and keeps answers hidden', async () => {
        const res = await generate({ difficulty: 'hard', topic: 'threads' });
        expect(res.status).toBe(201);
        const { questions, settings } = res.body.data;
        expect(questions.map((q) => q.type)).toEqual(['mcq', 'truefalse', 'short']);
        expect(questions[1].options).toEqual(['True', 'False']);
        expect(questions[2].options).toEqual([]);
        for (const q of questions) {
            expect(q.correctAnswer).toBeUndefined();
            expect(q.page).toBe(1);
        }
        expect(settings).toMatchObject({ difficulty: 'hard', topic: 'threads', focus: 'all', types: ['mcq', 'truefalse', 'short'] });
        expect(aiMock.prompts.at(-1)).toMatch(/All questions hard/);
        expect(aiMock.prompts.at(-1)).toMatch(/Only ask about this topic: threads/);
        expect(aiMock.prompts.at(-1)).toMatch(/\[Page 1\]/);
    });

    it('uses Amharic true/false labels for Amharic users', async () => {
        const amharic = await registerUser({ language: 'am' });
        const { document } = await createDocument(amharic.auth);
        const res = await api.post('/api/ai/generate-quiz').set(amharic.auth)
            .send({ documentId: document._id, numQuestions: 2, types: ['truefalse'] });
        expect(res.body.data.questions[0].options).toEqual(['እውነት', 'ሐሰት']);
        expect(res.body.data.title).toMatch(/ — ፈተና$/);
    });

    it('validates options', async () => {
        expect((await generate({ types: ['essay'] })).status).toBe(400);
        const weak = await generate({ focus: 'weak' });
        expect(weak.status).toBe(400);
        expect(weak.body.error).toMatch(/no weak spots/i);
    });
});

describe('practice attempts', () => {
    it('grades each answer at once and resumes after a refresh', async () => {
        const quizId = (await generate()).body.data._id;
        const started = await start(quizId, { mode: 'practice' });
        expect(started.status).toBe(201);
        const attemptId = started.body.data._id;
        expect(started.body.data.questions[0].correctAnswer).toBeUndefined();
        expect(started.body.data.document).toMatchObject({ title: 'Processes and Threads', sourceType: 'pdf' });
        expect(new Date(started.body.data.serverNow).getTime()).toBeGreaterThan(0);

        const right = await answer(attemptId, 0, 'Alpha');
        expect(right.body.data).toMatchObject({ grade: 'correct', correctAnswer: 'Alpha', explanation: 'Because of reason 1.', page: 1 });
        expect((await answer(attemptId, 0, 'Beta')).status).toBe(409); // locked after feedback
        expect((await answer(attemptId, 1, 'Maybe')).status).toBe(400); // not an option

        const before = await chatUsed();
        const short = await answer(attemptId, 2, 'Threads run code');
        expect(short.body.data).toMatchObject({ grade: 'partial', points: 0.5, gradedBy: 'ai', feedback: 'Feedback for answer 0.' });
        expect(await chatUsed()).toBe(before + 1);

        // Refresh: the same attempt comes back with the answered questions revealed
        const resumed = await start(quizId, { mode: 'practice' });
        expect(resumed.status).toBe(200);
        expect(resumed.body.data).toMatchObject({ _id: attemptId, resumed: true });
        expect(resumed.body.data.questions[0].correctAnswer).toBe('Alpha');
        expect(resumed.body.data.questions[1].correctAnswer).toBeUndefined();

        const done = await submit(attemptId);
        expect(done.body.data).toMatchObject({ status: 'completed', points: 1.5, score: 50 }); // question 1 unanswered
        expect(done.body.data.questions[1].correctAnswer).toBe('False');
    });
});

describe('exam attempts', () => {
    it('saves answers silently, grades on submit and allows retakes', async () => {
        const quizId = (await generate()).body.data._id;
        const attemptId = (await start(quizId, { mode: 'exam' })).body.data._id;

        const saved = await answer(attemptId, 0, 'Beta');
        expect(saved.body.data.grade).toBeNull();
        expect(saved.body.data.correctAnswer).toBeUndefined();
        await answer(attemptId, 0, 'Alpha'); // changed their mind
        await answer(attemptId, 1, 'False');
        await answer(attemptId, 2, SHORT_RIGHT);

        const before = await chatUsed();
        const done = await submit(attemptId);
        expect(done.status).toBe(200);
        expect(done.body.data).toMatchObject({ score: 100, points: 3 });
        expect(done.body.data.answers[2]).toMatchObject({ grade: 'correct', gradedBy: 'ai' });
        expect(await chatUsed()).toBe(before + 1); // one batched grading call

        const quiz = await Quiz.findById(quizId).lean();
        expect(quiz).toMatchObject({ score: 100, attemptCount: 1, bestScore: 100 });

        const retake = await start(quizId, { mode: 'exam' });
        expect(retake.status).toBe(201);
        expect(retake.body.data.questions[0].correctAnswer).toBeUndefined(); // hidden again
        await submit(retake.body.data._id);
        const history = await api.get(`/api/quizzes/${quizId}/attempts`).set(auth);
        expect(history.body.data.map((a) => a.score)).toEqual([0, 100]);
        expect((await Quiz.findById(quizId).lean())).toMatchObject({ score: 0, attemptCount: 2, bestScore: 100 });
    });

    it('enforces the time limit but still lets the student submit', async () => {
        const quizId = (await generate()).body.data._id;
        const started = await start(quizId, { mode: 'exam', timeLimitSec: 60 });
        const attemptId = started.body.data._id;
        expect(started.body.data.deadline).toBeTruthy();
        await answer(attemptId, 0, 'Alpha');
        await QuizAttempt.updateOne({ _id: attemptId }, { $set: { startedAt: new Date(Date.now() - 5 * 60 * 1000) } });
        const late = await answer(attemptId, 1, 'True');
        expect(late.status).toBe(409);
        expect(late.body.code).toBe('deadline_passed');
        const done = await submit(attemptId);
        expect(done.body.data.score).toBe(33);
    });

    it('falls back to automatic grading when the AI fails, and refunds it', async () => {
        const quizId = (await generate()).body.data._id;
        const attemptId = (await start(quizId)).body.data._id;
        await answer(attemptId, 2, SHORT_RIGHT);
        const before = await chatUsed();
        aiMock.fail = Object.assign(new Error('down'), { statusCode: 500 });
        const done = await submit(attemptId);
        expect(done.status).toBe(200);
        expect(done.body.data.answers[2]).toMatchObject({ gradedBy: 'auto' });
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(await chatUsed()).toBe(before);
    });

    it('keeps attempts private', async () => {
        const quizId = (await generate()).body.data._id;
        const attemptId = (await start(quizId)).body.data._id;
        const other = await registerUser();
        expect((await api.get(`/api/quizzes/attempts/${attemptId}`).set(other.auth)).status).toBe(404);
        expect((await api.put(`/api/quizzes/attempts/${attemptId}/answers/0`).set(other.auth).send({ response: 'Alpha' })).status).toBe(404);
    });
});

describe('after the quiz', () => {
    let quizId;
    let attemptId;
    beforeEach(async () => {
        quizId = (await generate()).body.data._id;
        attemptId = (await start(quizId)).body.data._id;
        await answer(attemptId, 0, 'Gamma');
        await submit(attemptId);
    });

    it('explains a mistake with page citations, once', async () => {
        const res = await api.post(`/api/quizzes/attempts/${attemptId}/answers/0/explain`).set(auth);
        expect(res.status).toBe(200);
        expect(res.body.data.text).toMatch(/\[S1\]/);
        expect(res.body.data.sources[0]).toMatchObject({ id: 'S1', page: 1 });
        expect(res.body.data.sources[0].quote).toBeTruthy();

        const prompts = aiMock.prompts.length;
        const before = await chatUsed();
        const again = await api.post(`/api/quizzes/attempts/${attemptId}/answers/0/explain`).set(auth);
        expect(again.body.data.text).toBe(res.body.data.text);
        expect(aiMock.prompts.length).toBe(prompts);
        expect(await chatUsed()).toBe(before);
    });

    it('turns missed questions into one deck without duplicates', async () => {
        const first = await api.post(`/api/quizzes/attempts/${attemptId}/cards`).set(auth).send({});
        expect(first.status).toBe(201);
        expect(first.body.data).toMatchObject({ added: 3, total: 3 });
        const deck = await Flashcard.findById(first.body.data.deckId).lean();
        expect(deck).toMatchObject({ title: expect.stringMatching(/Quiz/), sourceQuizId: expect.anything() });
        expect(deck.cards[0].answer).toMatch(/^Alpha\n\nBecause of reason 1\./);

        const again = await api.post(`/api/quizzes/attempts/${attemptId}/cards`).set(auth).send({});
        expect(again.body.data).toMatchObject({ added: 0, total: 3 });
    });

    it('aims a new quiz at weak spots', async () => {
        const res = await generate({ focus: 'weak' });
        expect(res.status).toBe(201);
        expect(aiMock.prompts.at(-1)).toMatch(/recently got these wrong[\s\S]*Question 1\? \(answer: Alpha\)/);
    });

    it('removes attempts with the quiz and the document', async () => {
        await api.delete(`/api/quizzes/${quizId}`).set(auth);
        expect(await QuizAttempt.countDocuments({ quizId })).toBe(0);

        const other = (await generate()).body.data._id;
        await start(other);
        await api.delete(`/api/documents/${documentId}`).set(auth);
        expect(await QuizAttempt.countDocuments({ documentId })).toBe(0);
    });
});

describe('older quizzes', () => {
    it('turns a completed quiz without attempts into one', async () => {
        const quizId = (await generate({ types: ['mcq'] })).body.data._id;
        await Quiz.updateOne({ _id: quizId }, {
            $set: {
                score: 33,
                completedAt: new Date(),
                userAnswers: [{ questionIndex: 0, selectedAnswer: 'Alpha', isCorrect: true }],
            },
        });
        const list = await api.get(`/api/quizzes/${documentId}`).set(auth);
        expect(list.body.data[0]).toMatchObject({ attemptCount: 1, bestScore: 33 });
        const history = await api.get(`/api/quizzes/${quizId}/attempts`).set(auth);
        expect(history.body.data).toHaveLength(1);
        expect((await start(quizId)).status).toBe(201); // retake allowed
    });
});

describe('automatic short-answer grading', () => {
    const question = { correctAnswer: 'Threads of a process share its memory and open files.' };
    it('grades by overlap with the model answer', () => {
        expect(autoGradeShort(question, 'threads share memory and open files').grade).toBe('correct');
        expect(autoGradeShort(question, 'threads share memory').grade).toBe('partial');
        expect(autoGradeShort(question, 'something else').grade).toBe('incorrect');
        expect(autoGradeShort(question, '').grade).toBe('incorrect');
    });
});
