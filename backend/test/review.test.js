import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { api, registerUser, createDocument } from './helpers.js';
import Flashcard from '../models/Flashcard.js';
import ReviewLog from '../models/ReviewLog.js';

let auth;
let deckId;
let cardIds;

const queue = (query = '') => api.get(`/api/review/queue${query}`).set(auth);
const rate = (cardId, rating, extra = {}) => api.post(`/api/review/${cardId}`).set(auth).send({ rating, ...extra });

beforeEach(async () => {
    ({ auth } = await registerUser());
    const { document } = await createDocument(auth);
    const gen = await api.post('/api/ai/generate-flashcards').set(auth).send({ documentId: document._id, count: 6 });
    deckId = gen.body.data._id;
    cardIds = gen.body.data.cards.map(c => c._id);
});

afterEach(() => {
    delete process.env.NEW_CARDS_PER_DAY;
});

describe('spaced repetition', () => {
    it('queues new cards with increasing intervals per rating', async () => {
        const res = await queue();
        expect(res.status).toBe(200);
        expect(res.body.data.counts).toMatchObject({ due: 0, new: 6 });
        const [first] = res.body.data.cards;
        expect(first).toMatchObject({ state: 0, documentTitle: 'Processes and Threads' });
        const { 1: again, 2: hard, 3: good, 4: easy } = first.intervals;
        expect(again).toBeLessThan(hard);
        expect(hard).toBeLessThan(good);
        expect(good).toBeLessThan(easy);
    });

    it('schedules a remembered card into the future and an forgotten one within minutes', async () => {
        const good = await rate(cardIds[0], 3);
        expect(good.status).toBe(201);
        expect(new Date(good.body.data.card.dueAt) - Date.now()).toBeGreaterThan(24 * 60 * 60 * 1000);

        const again = await rate(cardIds[1], 1);
        const wait = new Date(again.body.data.card.dueAt) - Date.now();
        expect(wait).toBeGreaterThan(0);
        expect(wait).toBeLessThan(15 * 60 * 1000);

        const res = await queue();
        const ids = res.body.data.cards.map(c => c.id);
        expect(ids).not.toContain(cardIds[0]);
        expect(ids).not.toContain(cardIds[1]); // learning, not due yet
        expect(res.body.data.nextDueAt).toBeTruthy();
    });

    it('returns overdue cards first', async () => {
        await rate(cardIds[0], 3);
        await rate(cardIds[1], 3);
        // Time travel: make card 1 overdue by a day and card 0 by an hour
        const deck = await Flashcard.findById(deckId);
        deck.cards.id(cardIds[1]).srs.dueAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
        deck.cards.id(cardIds[0]).srs.dueAt = new Date(Date.now() - 60 * 60 * 1000);
        await deck.save();

        const res = await queue();
        expect(res.body.data.counts.due).toBe(2);
        expect(res.body.data.cards.slice(0, 2).map(c => c.id)).toEqual([cardIds[1], cardIds[0]]);
    });

    it('limits new cards per day', async () => {
        process.env.NEW_CARDS_PER_DAY = '3';
        expect((await queue()).body.data.counts.new).toBe(3);
        for (const id of cardIds.slice(0, 3)) await rate(id, 4);
        const res = await queue();
        expect(res.body.data.counts).toMatchObject({ new: 0, newRemainingAfterToday: 3 });
    });

    it('ignores a retried request with the same clientId', async () => {
        const first = await rate(cardIds[0], 3, { clientId: 'abc-1' });
        const retry = await rate(cardIds[0], 3, { clientId: 'abc-1' });
        expect(first.status).toBe(201);
        expect(retry.status).toBe(200);
        expect(retry.body.data.replayed).toBe(true);
        expect(await ReviewLog.countDocuments({ cardId: cardIds[0] })).toBe(1);
        const deck = await Flashcard.findById(deckId).lean();
        expect(deck.cards.find(c => String(c._id) === cardIds[0]).srs.reps).toBe(1);
    });

    it('undoes the latest review of a card', async () => {
        const first = await rate(cardIds[0], 3);
        const second = await rate(cardIds[0], 1);

        expect((await api.post('/api/review/undo').set(auth).send({ reviewId: first.body.data.reviewId })).status).toBe(409);

        const undo = await api.post('/api/review/undo').set(auth).send({ reviewId: second.body.data.reviewId });
        expect(undo.status).toBe(200);
        expect(undo.body.data.card.state).toBe(2); // back to the state after the first review

        const undoFirst = await api.post('/api/review/undo').set(auth).send({ reviewId: first.body.data.reviewId });
        expect(undoFirst.body.data.card.state).toBe(0); // new again
        expect((await queue()).body.data.counts.new).toBe(6);
        expect((await api.get('/api/review/stats').set(auth)).body.data.reviewedToday).toBe(0);
    });

    it('rejects invalid ratings and other users\' cards', async () => {
        expect((await rate(cardIds[0], 5)).status).toBe(400);
        expect((await rate('not-an-id', 3)).status).toBe(400);
        const other = await registerUser();
        expect((await api.post(`/api/review/${cardIds[0]}`).set(other.auth).send({ rating: 3 })).status).toBe(404);
        expect((await api.get(`/api/review/queue?deckId=${deckId}`).set(other.auth)).status).toBe(404);
    });

    it('reports stats: due, new, today, streak, forecast, retention', async () => {
        await rate(cardIds[0], 3);
        const res = await api.get('/api/review/stats').set(auth).set('X-Timezone', 'Africa/Addis_Ababa');
        expect(res.body.data).toMatchObject({ dueNow: 0, newAvailable: 5, reviewedToday: 1, streak: 1, retention: null });
        expect(res.body.data.forecast).toHaveLength(7);

        // A review-state card recalled counts toward retention
        const deck = await Flashcard.findById(deckId);
        deck.cards.id(cardIds[0]).srs.dueAt = new Date(Date.now() - 1000);
        await deck.save();
        await rate(cardIds[0], 3);
        expect((await api.get('/api/review/stats').set(auth)).body.data.retention).toBe(100);

        const dashboard = await api.get('/api/progress/dashboard').set(auth);
        expect(dashboard.body.data.review).toMatchObject({ reviewedToday: 2, streak: 1 });
    });

    it('keeps "mark reviewed" working through the scheduler', async () => {
        const res = await api.post(`/api/flashcards/${cardIds[2]}/review`).set(auth);
        expect(res.status).toBe(200);
        const card = res.body.data.cards.find(c => c._id === cardIds[2]);
        expect(card.reviewCount).toBe(1);
        expect(card.srs.state).toBeGreaterThan(0);
        expect(await ReviewLog.countDocuments({ cardId: cardIds[2], rating: 3 })).toBe(1);
    });

    it('adds, edits and deletes cards, keeping the schedule when editing', async () => {
        const added = await api.post(`/api/flashcards/${deckId}/cards`).set(auth).send({ question: 'What is a PCB?', answer: 'Process control block.' });
        expect(added.status).toBe(201);
        expect(added.body.data.newCount).toBe(7);
        const newId = added.body.card._id;

        await rate(cardIds[0], 3);
        const edited = await api.put(`/api/flashcards/cards/${cardIds[0]}`).set(auth).send({ answer: 'Edited answer.' });
        const card = edited.body.card;
        expect(card.answer).toBe('Edited answer.');
        expect(card.srs.state).toBe(2);

        expect((await api.put(`/api/flashcards/cards/${cardIds[0]}`).set(auth).send({ question: '  ' })).status).toBe(400);
        expect((await api.post(`/api/flashcards/${deckId}/cards`).set(auth).send({ question: 'x' })).status).toBe(400);

        const removed = await api.delete(`/api/flashcards/cards/${newId}`).set(auth);
        expect(removed.status).toBe(200);
        expect(removed.body.data.cards).toHaveLength(6);

        const sets = await api.get('/api/flashcards').set(auth);
        expect(sets.body.data[0]).toMatchObject({ dueCount: 0, newCount: 5 });
    });

    it('removes review history with the deck', async () => {
        await rate(cardIds[0], 3);
        await api.delete(`/api/flashcards/${deckId}`).set(auth);
        expect(await ReviewLog.countDocuments({ deckId })).toBe(0);
    });
});
