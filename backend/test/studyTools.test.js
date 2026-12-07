import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { MockSpeechModelV4 } from 'ai/test';
import { setSpeechModelForTesting } from '../utils/aiService.js';
import { api, registerUser, createDocument, aiMock } from './helpers.js';
import StudyAsset from '../models/StudyAsset.js';

afterEach(() => {
    aiMock.fail = null;
    delete process.env.QUOTA_GENERATE_PER_DAY;
});

const usageOf = async (auth) => (await api.get('/api/usage').set(auth)).body.data.kinds.generate;

describe('study guide', () => {
    it('generates a guide with page references, saves it, and serves it again without AI', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);

        expect((await api.get(`/api/ai/study-guide/${document._id}`).set(auth)).body.data).toBe(null);
        const res = await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        expect(res.status).toBe(200);
        const guide = res.body.data.content;
        expect(guide.overview).toMatch(/Processes/);
        // The sample PDF has 2 pages: page 99 is dropped, empty terms are dropped
        expect(guide.keyTerms).toEqual([
            { term: 'Process', definition: 'A program in execution with its own address space.', page: 1 },
            { term: 'Thread', definition: 'The unit of execution inside a process.', page: null },
        ]);
        expect(guide.mainIdeas[0]).toMatchObject({ title: 'Threads share memory', page: 2 });
        expect(guide.examQuestions[0]).toMatchObject({ question: expect.any(String), answer: expect.any(String), page: 2 });
        expect(await usageOf(auth)).toMatchObject({ used: 1 });
        // The prompt carries the page markers the model cites
        expect(aiMock.prompts.at(-1)).toMatch(/\[Page 1\][\s\S]*\[Page 2\]/);

        const saved = await api.get(`/api/ai/study-guide/${document._id}`).set(auth);
        expect(saved.body.data).toMatchObject({ content: guide, language: 'en' });
        expect(await usageOf(auth)).toMatchObject({ used: 1 });
    });

    it('keeps one guide per language and serves the user\'s', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        expect(await StudyAsset.countDocuments({ documentId: document._id, type: 'guide' })).toBe(1);

        await api.put('/api/auth/profile').set(auth).send({ language: 'am' });
        await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        expect(aiMock.prompts.at(-1)).toMatch(/Amharic/);
        expect(await StudyAsset.countDocuments({ documentId: document._id, type: 'guide' })).toBe(2);
        expect((await api.get(`/api/ai/study-guide/${document._id}`).set(auth)).body.data.language).toBe('am');
    });

    it('refunds the allowance when the AI fails, and is private to its owner', async () => {
        const { auth } = await registerUser();
        const other = await registerUser();
        const { document } = await createDocument(auth);

        aiMock.fail = Object.assign(new Error('upstream exploded'), { statusCode: 500 });
        const failed = await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        expect(failed.status).toBe(502);
        expect(failed.body.error).toMatch(/study guide/);
        aiMock.fail = null;
        await new Promise((resolve) => setTimeout(resolve, 50)); // refunds run after the response
        expect(await usageOf(auth)).toMatchObject({ used: 0 });

        expect((await api.post('/api/ai/generate-study-guide').set(other.auth).send({ documentId: document._id })).status).toBe(404);
        await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        expect((await api.get(`/api/ai/study-guide/${document._id}`).set(other.auth)).body.data).toBe(null);
        expect((await api.get('/api/ai/study-guide/not-an-id').set(auth)).status).toBe(400);
    });

    it('counts against the daily generate limit', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        process.env.QUOTA_GENERATE_PER_DAY = '1';
        expect((await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id })).status).toBe(200);
        expect((await api.post('/api/ai/generate-mind-map').set(auth).send({ documentId: document._id })).status).toBe(429);
    });
});

describe('mind map', () => {
    it('generates and saves a mind map', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        const res = await api.post('/api/ai/generate-mind-map').set(auth).send({ documentId: document._id });
        expect(res.status).toBe(200);
        expect(res.body.data.content).toEqual({
            central: 'Processes and threads',
            branches: [
                { label: 'Processes', page: 1, children: [{ label: 'Own address space', details: ['Scheduled by the OS'] }] },
                { label: 'Threads', page: 2, children: [{ label: 'Share memory', details: [] }, { label: 'Cheap switching', details: [] }] },
            ],
        });
        const saved = await api.get(`/api/ai/mind-map/${document._id}`).set(auth);
        expect(saved.body.data.content.central).toBe('Processes and threads');
    });

    it('is deleted with its document', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        await api.post('/api/ai/generate-mind-map').set(auth).send({ documentId: document._id });
        await api.post('/api/ai/generate-study-guide').set(auth).send({ documentId: document._id });
        expect(await StudyAsset.countDocuments({ documentId: document._id })).toBe(2);
        expect((await api.delete(`/api/documents/${document._id}`).set(auth)).status).toBe(200);
        expect(await StudyAsset.countDocuments({ documentId: document._id })).toBe(0);
    });
});

describe('audio overview', () => {
    // A real (tiny) WAV file: 16-bit mono PCM, two samples
    const wav = (() => {
        const b = Buffer.alloc(48);
        b.write('RIFF', 0);
        b.writeUInt32LE(40, 4);
        b.write('WAVEfmt ', 8);
        b.writeUInt32LE(16, 16);
        b.writeUInt16LE(1, 20);
        b.writeUInt16LE(1, 22);
        b.writeUInt32LE(24000, 24);
        b.writeUInt32LE(48000, 28);
        b.writeUInt16LE(2, 32);
        b.writeUInt16LE(16, 34);
        b.write('data', 36);
        b.writeUInt32LE(4, 40);
        return new Uint8Array(b);
    })();
    const speech = { fail: null, texts: [] };
    const speechModel = new MockSpeechModelV4({
        doGenerate: async ({ text }) => {
            speech.texts.push(text);
            if (speech.fail) throw speech.fail;
            return { audio: wav, warnings: [], response: { timestamp: new Date(), modelId: 'mock-tts' } };
        },
    });

    beforeAll(() => setSpeechModelForTesting(speechModel));
    afterAll(() => {
        setSpeechModelForTesting(null);
        delete process.env.AUDIO_OVERVIEWS;
    });
    afterEach(() => {
        speech.fail = null;
        process.env.AUDIO_OVERVIEWS = 'on';
    });
    const audioUsed = async (auth) => (await api.get('/api/usage').set(auth)).body.data.kinds.audio.used;

    it('is off unless AUDIO_OVERVIEWS=on, and then charges nothing', async () => {
        delete process.env.AUDIO_OVERVIEWS;
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        expect((await api.get(`/api/ai/audio/${document._id}`).set(auth)).body.data).toEqual({ enabled: false, audio: null });
        expect((await api.post('/api/ai/generate-audio').set(auth).send({ documentId: document._id })).status).toBe(404);
        expect(await audioUsed(auth)).toBe(0);
    });

    it('records a spoken overview, stores it, and replaces the old recording', async () => {
        process.env.AUDIO_OVERVIEWS = 'on';
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        const res = await api.post('/api/ai/generate-audio').set(auth).send({ documentId: document._id });
        expect(res.status).toBe(200);
        const { url, script, mediaType, bytes } = res.body.data.content;
        expect(mediaType).toBe('audio/wav');
        expect(bytes).toBe(wav.length);
        expect(globalThis.__blob.files.get(url)).toEqual(wav);
        expect(url).toMatch(/\/audio\/overview-\w+\.wav$/);
        // The speech model reads the cleaned script
        expect(script).not.toMatch(/\*/);
        expect(speech.texts.at(-1)).toBe(script);
        expect(await audioUsed(auth)).toBe(1);

        const saved = (await api.get(`/api/ai/audio/${document._id}`).set(auth)).body.data;
        expect(saved).toMatchObject({ enabled: true, audio: { content: { url }, language: 'en' } });

        const again = await api.post('/api/ai/generate-audio').set(auth).send({ documentId: document._id });
        expect(again.body.data.content.url).not.toBe(url);
        expect(globalThis.__blob.deleted).toContain(url);
        expect(await StudyAsset.countDocuments({ documentId: document._id, type: 'audio' })).toBe(1);
    });

    it('refunds the allowance when recording fails, and saves nothing', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        speech.fail = Object.assign(new Error('tts down'), { statusCode: 500 });
        const res = await api.post('/api/ai/generate-audio').set(auth).send({ documentId: document._id });
        expect(res.status).toBe(502);
        expect(res.body.error).toMatch(/record the audio overview/);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(await audioUsed(auth)).toBe(0);
        expect(await StudyAsset.countDocuments({ documentId: document._id })).toBe(0);
    });

    it('deletes the recording with its document and with the account', async () => {
        const user = await registerUser();
        const first = (await createDocument(user.auth)).document;
        const second = (await createDocument(user.auth)).document;
        const urlOf = async (doc) => (await api.post('/api/ai/generate-audio').set(user.auth).send({ documentId: doc._id })).body.data.content.url;
        const one = await urlOf(first);
        const two = await urlOf(second);

        await api.delete(`/api/documents/${first._id}`).set(user.auth);
        expect(globalThis.__blob.deleted).toContain(one);
        expect(globalThis.__blob.deleted).not.toContain(two);

        await api.delete('/api/auth/account').set(user.auth).send({ password: user.password });
        expect(globalThis.__blob.deleted).toContain(two);
    });
});
