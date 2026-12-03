import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import { api, registerUser, createDocument, aiMock, mockModel } from './helpers.js';
import { setModelForTesting } from '../utils/aiService.js';
import Usage from '../models/Usage.js';
import { dayKey } from '../utils/day.js';

let auth;
let documentId;

beforeAll(async () => {
    ({ auth } = await registerUser());
    ({ document: { _id: documentId } } = await createDocument(auth));
});

afterEach(() => {
    aiMock.fail = null;
    delete process.env.QUOTA_CHAT_PER_DAY;
    delete process.env.QUOTA_GENERATE_PER_DAY;
    delete process.env.AI_GLOBAL_DAILY_BUDGET;
});

describe('AI study tools', () => {
    it('generates flashcards and clamps the count', async () => {
        const res = await api.post('/api/ai/generate-flashcards').set(auth).send({ documentId, count: 999 });
        expect(res.status).toBe(201);
        expect(res.body.data.cards).toHaveLength(30);
        expect(res.body.data.cards[0]).toMatchObject({ question: expect.any(String), answer: expect.any(String) });
    });

    it('never reveals quiz answers before submission', async () => {
        const gen = await api.post('/api/ai/generate-quiz').set(auth).send({ documentId, numQuestions: 4 });
        expect(gen.status).toBe(201);
        const quizId = gen.body.data._id;
        expect(gen.body.data.title).toMatch(/ — Quiz$/);
        for (const q of gen.body.data.questions) {
            expect(q.options).toHaveLength(4);
            expect(q.correctAnswer).toBeUndefined();
            expect(q.explanation).toBeUndefined();
        }

        const byId = await api.get(`/api/quizzes/quiz/${quizId}`).set(auth);
        expect(byId.body.data.questions[0].correctAnswer).toBeUndefined();
        const list = await api.get(`/api/quizzes/${documentId}`).set(auth);
        expect(list.body.data[0].questions[0].correctAnswer).toBeUndefined();

        // Mock answers: question i has correct option index i % 4 → Alpha, Beta, Gamma, Delta
        const answers = ['Alpha', 'Beta', 'Gamma', 'Alpha'].map((selectedAnswer, questionIndex) => ({ questionIndex, selectedAnswer }));
        const submit = await api.post(`/api/quizzes/${quizId}/submit`).set(auth).send({ answers });
        expect(submit.status).toBe(200);
        expect(submit.body.data.correctCount).toBe(3);
        expect(submit.body.data.score).toBe(75);

        const results = await api.get(`/api/quizzes/${quizId}/results`).set(auth);
        expect(results.body.data.results[3]).toMatchObject({ correctAnswer: 'Delta', selectedAnswer: 'Alpha', isCorrect: false });

        // Still hidden afterwards: the quiz can be retaken (answers come with an attempt's results)
        const afterSubmit = await api.get(`/api/quizzes/quiz/${quizId}`).set(auth);
        expect(afterSubmit.body.data.questions[0].correctAnswer).toBeUndefined();
        expect(afterSubmit.body.data).toMatchObject({ attemptCount: 1, bestScore: 75 });

        const all = await api.get('/api/quizzes').set(auth);
        expect(all.status).toBe(200);
        const listed = all.body.data.find(q => q._id === quizId);
        expect(listed).toMatchObject({ score: 75, totalQuestions: 4, documentId: { title: 'Processes and Threads' } });
        expect(listed.questions[0].correctAnswer).toBeUndefined();
        expect(listed.userAnswers).toBeUndefined();
    });

    it('summarizes, chats with history and explains concepts', async () => {
        const summary = await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
        expect(summary.status).toBe(200);
        expect(summary.body.data.summary).toMatch(/process/);

        await api.post('/api/ai/chat').set(auth).send({ documentId, question: 'What is a thread?' });
        const chat = await api.post('/api/ai/chat').set(auth).send({ documentId, question: 'And a process (briefly)?' });
        expect(chat.status).toBe(200);
        expect(aiMock.prompts.at(-1)).toMatch(/What is a thread\?/); // earlier turn included as history

        const history = await api.get(`/api/ai/chat-history/${documentId}`).set(auth);
        expect(history.body.data).toHaveLength(4);

        const explain = await api.post('/api/ai/explain-concept').set(auth).send({ documentId, concept: 'context switching' });
        expect(explain.status).toBe(200);
        expect(aiMock.prompts.at(-1)).toMatch(/Context switching between threads/);
    });

    it("writes study material in the user's language", async () => {
        const amharic = await registerUser({ language: 'am' });
        const { document } = await createDocument(amharic.auth);
        await api.post('/api/ai/generate-summary').set(amharic.auth).send({ documentId: document._id });
        expect(aiMock.prompts.at(-1)).toMatch(/Amharic/);

        await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
        expect(aiMock.prompts.at(-1)).toMatch(/Write all of your output in English/);
    });

    it('falls back to the next model when one is out of quota', async () => {
        let exhaustedCalls = 0;
        const exhausted = new MockLanguageModelV4({
            doGenerate: async () => {
                exhaustedCalls += 1;
                throw Object.assign(new Error('quota exceeded'), { statusCode: 429 });
            },
        });
        setModelForTesting([exhausted, mockModel]);
        try {
            const first = await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
            expect(first.status).toBe(200);
            const second = await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
            expect(second.status).toBe(200);
            expect(exhaustedCalls).toBe(1); // skipped while cooling down
        } finally {
            setModelForTesting(mockModel);
        }
    });

    it('moves on from a model that hangs', async () => {
        process.env.AI_GENERATE_TIMEOUT_MS = '200';
        const hanging = new MockLanguageModelV4({
            doGenerate: (options) => new Promise((_, reject) => {
                options.abortSignal?.addEventListener('abort', () => reject(options.abortSignal.reason));
            }),
        });
        setModelForTesting([hanging, mockModel]);
        try {
            const started = Date.now();
            const res = await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
            expect(res.status).toBe(200);
            expect(Date.now() - started).toBeLessThan(5000);
        } finally {
            delete process.env.AI_GENERATE_TIMEOUT_MS;
            setModelForTesting(mockModel);
        }
    });

    it('returns a friendly error when the AI fails', async () => {
        aiMock.fail = Object.assign(new Error('upstream exploded'), { statusCode: 500 });
        const res = await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
        expect(res.status).toBe(502);
        expect(res.body.error).toMatch(/Failed to generate the summary/);
    });
});

describe('daily AI limits', () => {
    it('enforces the per-user limit exactly under parallel requests', async () => {
        const user = await registerUser();
        const { document } = await createDocument(user.auth);
        process.env.QUOTA_CHAT_PER_DAY = '7';

        const results = await Promise.all(Array.from({ length: 20 }, () =>
            api.post('/api/ai/chat').set(user.auth).send({ documentId: document._id, question: 'What is a process?' })));
        const statuses = results.map(r => r.status);
        expect(statuses.filter(s => s === 200)).toHaveLength(7);
        expect(statuses.filter(s => s === 429)).toHaveLength(13);

        const usage = await api.get('/api/usage').set(user.auth);
        expect(usage.body.data.kinds.chat).toEqual({ used: 7, limit: 7, remaining: 0 });
    });

    it('refunds the allowance when a request fails', async () => {
        const user = await registerUser();
        const { document } = await createDocument(user.auth);

        aiMock.fail = new Error('boom');
        expect((await api.post('/api/ai/generate-summary').set(user.auth).send({ documentId: document._id })).status).toBe(502);
        expect((await api.post('/api/ai/generate-summary').set(user.auth).send({ documentId: 'nope' })).status).toBe(404);

        await new Promise(resolve => setTimeout(resolve, 50)); // refunds run after the response
        const usage = await api.get('/api/usage').set(user.auth);
        expect(usage.body.data.kinds.generate.used).toBe(0);
    });

    it('stops all AI calls when the global daily budget is spent', async () => {
        const user = await registerUser();
        const { document } = await createDocument(user.auth);
        const global = await Usage.findOne({ key: 'global', day: dayKey('UTC') }).lean();
        process.env.AI_GLOBAL_DAILY_BUDGET = String((global?.counts?.units || 0) + 2);

        const ok = await api.post('/api/ai/chat').set(user.auth).send({ documentId: document._id, question: 'one?' });
        expect(ok.status).toBe(200);
        expect((await api.post('/api/ai/chat').set(user.auth).send({ documentId: document._id, question: 'two?' })).status).toBe(200);
        const blocked = await api.post('/api/ai/chat').set(user.auth).send({ documentId: document._id, question: 'three?' });
        expect(blocked.status).toBe(503);

        // The user's own allowance was refunded for the blocked call
        const usage = await api.get('/api/usage').set(user.auth);
        expect(usage.body.data.kinds.chat.used).toBe(2);
    });
});
