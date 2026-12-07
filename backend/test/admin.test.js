import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { api, registerUser } from './helpers.js';
import PrepReport from '../models/PrepReport.js';
import Quiz from '../models/Quiz.js';
import { TRACKS } from '../prep/index.js';

const driving = TRACKS.driving;
const [q1, q2] = driving.questions;

describe('question report review (admin)', () => {
    let admin;
    let student;
    let other;

    beforeAll(async () => {
        admin = await registerUser();
        student = await registerUser();
        other = await registerUser();
        // Any case, spaces around entries
        process.env.ADMIN_EMAILS = ` reviewer@example.org , ${admin.email.toUpperCase()} `;
        await PrepReport.create([
            { userId: student.user.id, track: 'driving', questionId: q1.id, reason: 'wrong_answer', note: 'Answer B is right', language: 'en' },
            { userId: other.user.id, track: 'driving', questionId: q1.id, reason: 'translation', note: '', language: 'am' },
            { userId: student.user.id, track: 'driving', questionId: q2.id, reason: 'unclear', language: 'en' },
            { userId: other.user.id, track: 'driving', questionId: 'removed-99', reason: 'other', language: 'en' },
        ]);
    });

    afterAll(() => {
        delete process.env.ADMIN_EMAILS;
    });

    const asAdmin = (method, url) => api[method](url).set(admin.auth);

    it('is hidden from everyone but admins', async () => {
        expect((await api.get('/api/admin/reports')).status).toBe(401);
        for (const auth of [student.auth, other.auth]) {
            const res = await api.get('/api/admin/reports').set(auth);
            expect(res.status).toBe(404);
            expect(res.body.error).toBe('Route not found');
            expect((await api.put('/api/admin/reports/question').set(auth).send({ track: 'driving', questionId: q1.id, status: 'fixed' })).status).toBe(404);
        }
        expect((await api.get('/api/auth/profile').set(admin.auth)).body.data.isAdmin).toBe(true);
        expect((await api.get('/api/auth/profile').set(student.auth)).body.data.isAdmin).toBe(false);

        const saved = process.env.ADMIN_EMAILS;
        delete process.env.ADMIN_EMAILS;
        expect((await asAdmin('get', '/api/admin/reports')).status).toBe(404);
        process.env.ADMIN_EMAILS = saved;
    });

    it('groups open reports by question, most reported first, without who reported them', async () => {
        const res = await asAdmin('get', '/api/admin/reports');
        expect(res.status).toBe(200);
        const { questions, tracks } = res.body.data;
        expect(questions.map((q) => q.questionId)[0]).toBe(q1.id);
        expect(questions.map((q) => q.questionId).slice(1).sort()).toEqual([q2.id, 'removed-99'].sort());

        const [first] = questions;
        expect(first).toMatchObject({ track: 'driving', count: 2, byReason: { wrong_answer: 1, translation: 1 } });
        expect(first.trackTitle).toEqual(driving.title);
        expect(first.question).toMatchObject({ id: q1.id, question: q1.question, explanation: q1.explanation, difficulty: q1.difficulty });
        expect(first.question.options[0]).toEqual({ text: q1.options[0], correct: true });
        expect(first.question.options.filter((o) => o.correct)).toHaveLength(1);
        expect(first.reports.map((r) => r.note)).toContain('Answer B is right');
        // A question that's no longer in the bank still shows its reports
        expect(questions.find((q) => q.questionId === 'removed-99').question).toBe(null);

        const body = JSON.stringify(res.body);
        for (const user of [student, other]) {
            expect(body).not.toContain(user.user.id);
            expect(body).not.toContain(user.email);
        }
        expect(tracks.find((t) => t.id === 'driving').open).toBe(4);
    });

    it('filters by track, reason and status', async () => {
        const translation = (await asAdmin('get', '/api/admin/reports?reason=translation')).body.data.questions;
        expect(translation.map((q) => [q.questionId, q.count])).toEqual([[q1.id, 1]]);
        expect((await asAdmin('get', '/api/admin/reports?track=driving&status=fixed')).body.data.questions).toEqual([]);
        expect((await asAdmin('get', '/api/admin/reports?track=nope')).status).toBe(400);
        expect((await asAdmin('get', '/api/admin/reports?reason=spam')).status).toBe(400);
        expect((await asAdmin('get', '/api/admin/reports?status=closed')).status).toBe(400);
    });

    it('resolves every open report of a question, and can reopen them', async () => {
        const fix = await asAdmin('put', '/api/admin/reports/question').send({ track: 'driving', questionId: q1.id, status: 'fixed' });
        expect(fix.status).toBe(200);
        expect(fix.body.data.updated).toBe(2);
        let open = (await asAdmin('get', '/api/admin/reports')).body.data;
        expect(open.questions.map((q) => q.questionId)).not.toContain(q1.id);
        expect(open.tracks.find((t) => t.id === 'driving').open).toBe(2);
        const fixed = (await asAdmin('get', '/api/admin/reports?status=fixed')).body.data.questions;
        expect(fixed.map((q) => q.questionId)).toEqual([q1.id]);

        // Nothing open left for that question
        expect((await asAdmin('put', '/api/admin/reports/question').send({ track: 'driving', questionId: q1.id, status: 'dismissed' })).status).toBe(404);

        const reopen = await asAdmin('put', '/api/admin/reports/question').send({ track: 'driving', questionId: q1.id, from: 'fixed', status: 'open' });
        expect(reopen.body.data.updated).toBe(2);
        open = (await asAdmin('get', '/api/admin/reports')).body.data;
        expect(open.questions[0].questionId).toBe(q1.id);

        expect((await asAdmin('put', '/api/admin/reports/question').send({ track: 'driving', questionId: q1.id, status: 'gone' })).status).toBe(400);
        expect((await asAdmin('put', '/api/admin/reports/question').send({ status: 'fixed' })).status).toBe(400);
    });

    it('changes one report', async () => {
        const [group] = (await asAdmin('get', `/api/admin/reports?reason=unclear`)).body.data.questions;
        const id = group.reports[0].id;
        const res = await asAdmin('put', `/api/admin/reports/${id}`).send({ status: 'dismissed' });
        expect(res.body.data).toEqual({ id, status: 'dismissed' });
        expect((await asAdmin('get', '/api/admin/reports?status=dismissed')).body.data.questions[0].questionId).toBe(q2.id);
        expect((await asAdmin('put', `/api/admin/reports/${id}`).send({ status: 'nope' })).status).toBe(400);
        expect((await asAdmin('put', '/api/admin/reports/not-an-id').send({ status: 'open' })).status).toBe(404);
        expect((await asAdmin('put', '/api/admin/reports/000000000000000000000000').send({ status: 'open' })).status).toBe(404);
    });

    it('takes a new report after a question was fixed', async () => {
        await asAdmin('put', '/api/admin/reports/question').send({ track: 'driving', questionId: q2.id, from: 'dismissed', status: 'fixed' });
        const size = driving.practiceSize;
        driving.practiceSize = 50; // every question of the unit, so q2 is in the session
        let quizId;
        try {
            ({ quizId } = (await api.post('/api/prep/driving/practice').set(student.auth).send({ unit: q2.unit })).body.data);
        } finally {
            driving.practiceSize = size;
        }
        const questionIndex = (await Quiz.findById(quizId).lean()).questions.findIndex((q) => q.prepId === q2.id);
        expect((await api.post('/api/prep/driving/report').set(student.auth).send({ quizId, questionIndex, reason: 'unclear' })).status).toBe(201);
        const open = (await asAdmin('get', '/api/admin/reports?reason=unclear')).body.data.questions;
        expect(open.map((q) => [q.questionId, q.count])).toEqual([[q2.id, 1]]);
        expect(await PrepReport.countDocuments({ questionId: q2.id })).toBe(2);
    });
});
