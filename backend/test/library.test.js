import { describe, it, expect, beforeAll } from 'vitest';
import { api, registerUser } from './helpers.js';
import LibraryItem from '../models/LibraryItem.js';
import Usage from '../models/Usage.js';

const card = (n, lang) => ({ question: `${lang} Q${n}?`, answer: `${lang} A${n}.`, difficulty: 'easy' });
const question = (n, lang) => ({
    question: `${lang} question ${n}?`,
    options: [`${lang} a`, `${lang} b`, `${lang} c`, `${lang} d`],
    correctAnswer: `${lang} b`,
    explanation: `${lang} because.`,
    difficulty: 'medium',
});

const topic = (slug, audience, order, subject = 'Biology') => ({
    slug,
    audience,
    order,
    subject: { en: subject, am: 'ባዮሎጂ' },
    title: { en: `Topic ${slug}`, am: `ርዕስ ${slug}` },
    summary: { en: `Summary of ${slug}`, am: `ማጠቃለያ ${slug}` },
    notes: { en: `## Overview\nEnglish notes for ${slug}`, am: `## አጠቃላይ\nየአማርኛ ማስታወሻ ${slug}` },
    cards: { en: [1, 2, 3, 4].map(n => card(n, 'en')), am: [1, 2, 3, 4].map(n => card(n, 'am')) },
    quiz: { en: [1, 2].map(n => question(n, 'en')), am: [1, 2].map(n => question(n, 'am')) },
    sourceText: 'Photosynthesis converts light energy into chemical energy stored in glucose. '.repeat(40),
    source: { title: 'Photosynthesis', url: 'https://en.wikipedia.org/wiki/Photosynthesis', publisher: 'Wikipedia', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' },
    estimatedMinutes: 8,
});

beforeAll(async () => {
    await LibraryItem.create([
        topic('photosynthesis', 'high-school', 1),
        topic('derivatives', 'university', 2, 'Calculus'),
        { ...topic('hidden-topic', 'general', 3), published: false },
    ]);
});

describe('library', () => {
    it('lists published topics publicly, in order, without heavy fields', async () => {
        const res = await api.get('/api/library');
        expect(res.status).toBe(200);
        expect(res.headers['cache-control']).toMatch(/s-maxage/);
        expect(res.body.data.map(t => t.slug)).toEqual(['photosynthesis', 'derivatives']);
        expect(res.body.data[0]).toMatchObject({ title: 'Topic photosynthesis', cardCount: 4, questionCount: 2, source: { license: 'CC BY-SA 4.0' } });
        expect(res.body.data[0].notes).toBeUndefined();
        expect(res.body.data[0].sourceText).toBeUndefined();
    });

    it('filters by audience, subject and search, and localises', async () => {
        expect((await api.get('/api/library?audience=university')).body.data.map(t => t.slug)).toEqual(['derivatives']);
        expect((await api.get('/api/library?subject=calculus')).body.data.map(t => t.slug)).toEqual(['derivatives']);
        expect((await api.get('/api/library?q=photosynthesis')).body.data.map(t => t.slug)).toEqual(['photosynthesis']);
        const am = await api.get('/api/library?lang=am');
        expect(am.body.data[0].title).toBe('ርዕስ photosynthesis');
    });

    it('returns a topic with notes in the requested language', async () => {
        const res = await api.get('/api/library/photosynthesis?lang=am');
        expect(res.status).toBe(200);
        expect(res.body.data.notes).toMatch(/የአማርኛ/);
        expect(res.body.data.sampleCards).toHaveLength(3);
        expect((await api.get('/api/library/hidden-topic')).status).toBe(404);
        expect((await api.get('/api/library/nope')).status).toBe(404);
    });

    it('adds a topic as a ready document with deck and quiz, once, without using AI allowance', async () => {
        const { auth, user } = await registerUser({ language: 'am' });
        expect((await api.post('/api/library/photosynthesis/add')).status).toBe(401);

        const first = await api.post('/api/library/photosynthesis/add').set(auth);
        expect(first.status).toBe(201);
        const { documentId } = first.body.data;

        const again = await api.post('/api/library/photosynthesis/add').set(auth);
        expect(again.status).toBe(200);
        expect(again.body.data).toEqual({ documentId, created: false });

        const doc = await api.get(`/api/documents/${documentId}`).set(auth);
        expect(doc.body.data).toMatchObject({ title: 'ርዕስ photosynthesis', status: 'ready', sourceType: 'library', flashcardCount: 1, quizCount: 1 });
        expect(doc.body.data.library.notes).toMatch(/የአማርኛ/);
        expect(doc.body.data.library.source.url).toMatch(/wikipedia/);

        const decks = await api.get(`/api/flashcards/${documentId}`).set(auth);
        expect(decks.body.data[0].cards[0].question).toBe('am Q1?');
        // Named after the topic (like its quiz), not left as an undated "set"
        expect(decks.body.data[0].title).toBe('ርዕስ photosynthesis — ፍላሽ ካርዶች');

        const quizzes = await api.get(`/api/quizzes/${documentId}`).set(auth);
        expect(quizzes.body.data[0].questions[0].correctAnswer).toBeUndefined();
        expect(quizzes.body.data[0].title).toMatch(/ፈተና/);

        expect(await Usage.countDocuments({ key: `u:${user.id}` })).toBe(0);
        const list = (await api.get('/api/documents').set(auth)).body.data;
        expect(list).toHaveLength(1);
        // The list tells the library which topics this user already has
        expect(list[0].librarySlug).toBe('photosynthesis');
    });

    it('handles parallel adds without duplicates', async () => {
        const { auth } = await registerUser();
        const results = await Promise.all([1, 2, 3, 4].map(() => api.post('/api/library/derivatives/add').set(auth)));
        const ids = new Set(results.map(r => String(r.body.data.documentId)));
        expect(ids.size).toBe(1);
        expect(results.filter(r => r.status === 201)).toHaveLength(1);
        expect((await api.get('/api/documents').set(auth)).body.data).toHaveLength(1);
    });

    it('lets AI chat work on a library document', async () => {
        const { auth } = await registerUser();
        const { body } = await api.post('/api/library/photosynthesis/add').set(auth);
        const chat = await api.post('/api/ai/chat').set(auth).send({ documentId: body.data.documentId, question: 'What does photosynthesis convert?' });
        expect(chat.status).toBe(200);
        expect(chat.body.data.answer).toBeTruthy();
    });
});
