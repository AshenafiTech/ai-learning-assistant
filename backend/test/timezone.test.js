import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { api, registerUser, createDocument } from './helpers.js';

// 21:30 UTC is already 00:30 the next day in Addis Ababa (UTC+3): days must follow the user's zone
describe('days late in the UTC day', () => {
    beforeAll(() => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-02T21:30:00Z') });
    });
    afterAll(() => {
        vi.useRealTimers();
    });

    it('counts reviews and the streak in the time zone the user is in now', async () => {
        const { auth } = await registerUser(); // starts in UTC
        const { document } = await createDocument(auth);
        const deck = await api.post('/api/ai/generate-flashcards').set(auth).send({ documentId: document._id, count: 3 });
        await api.post(`/api/review/${deck.body.data.cards[0]._id}`).set(auth).send({ rating: 3 });
        await api.post(`/api/flashcards/${deck.body.data.cards[1]._id}/review`).set(auth);

        // The browser reports Addis Ababa: the reviews above happened "today" there too
        const addis = { 'X-Timezone': 'Africa/Addis_Ababa' };
        const stats = await api.get('/api/review/stats').set(auth).set(addis);
        expect(stats.body.data).toMatchObject({ reviewedToday: 2, streak: 1 });
        const dashboard = await api.get('/api/progress/dashboard').set(auth).set(addis);
        expect(dashboard.body.data.overview.studyStreak).toBe(1);
    });
});
