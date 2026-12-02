import { describe, it, expect } from 'vitest';
import { api, registerUser, createDocument } from './helpers.js';

describe('dashboard', () => {
    it('reports counts, average score and a streak', async () => {
        const { auth } = await registerUser();
        const empty = await api.get('/api/progress/dashboard').set(auth);
        expect(empty.status).toBe(200);
        expect(empty.body.data.overview).toMatchObject({ totalDocuments: 0, studyStreak: 0, averageScore: 0 });

        const { document } = await createDocument(auth);
        const set = await api.post('/api/ai/generate-flashcards').set(auth).send({ documentId: document._id, count: 4 });
        const cardId = set.body.data.cards[0]._id;
        await api.post(`/api/flashcards/${cardId}/review`).set(auth);
        await api.put(`/api/flashcards/${cardId}/star`).set(auth);

        const quiz = await api.post('/api/ai/generate-quiz').set(auth).send({ documentId: document._id, numQuestions: 2 });
        await api.post(`/api/quizzes/${quiz.body.data._id}/submit`).set(auth)
            .send({ answers: [{ questionIndex: 0, selectedAnswer: 'Alpha' }, { questionIndex: 1, selectedAnswer: 'Alpha' }] });

        const res = await api.get('/api/progress/dashboard').set(auth).set('X-Timezone', 'Africa/Addis_Ababa');
        expect(res.body.data.overview).toMatchObject({
            totalDocuments: 1,
            totalFlashcardSets: 1,
            totalFlashcards: 4,
            reviewedFlashcards: 1,
            starredFlashcards: 1,
            totalQuizzes: 1,
            completedQuizzes: 1,
            averageScore: 50,
            studyStreak: 1,
        });
        expect(res.body.data.recentActivities.documents).toHaveLength(1);
        expect(res.body.data.recentActivities.quizzes[0].documentId.title).toBe('Processes and Threads');
    });
});
