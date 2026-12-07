import { describe, it, expect } from 'vitest';
import { api, registerUser } from './helpers.js';
import { TRACKS, validateTrack } from '../prep/index.js';
import { DEPARTMENTS } from '../../frontend/ai-learning-assistant/src/lib/departments.js';
import { skillLevel, mockAllocation } from '../controllers/prepController.js';
import PrepReport from '../models/PrepReport.js';

const track = TRACKS.driving;
const exitTracks = Object.values(TRACKS).filter((t) => t.exam === 'exit');
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** The bank question an attempt question was made from (texts are in `lang`). */
const bankQuestion = (q, lang = 'en') =>
    track.questions.find((b) => b.question[lang] === q.question && sameSet(b.options.map((o) => o[lang]), q.options));

const answer = (auth, attemptId, index, response) =>
    api.put(`/api/quizzes/attempts/${attemptId}/answers/${index}`).set(auth).send({ response });

describe('exam prep content', () => {
    it('loads a valid driving track', () => {
        expect(track.questions.length).toBeGreaterThanOrEqual(60);
        expect(track.units).toHaveLength(8);
    });

    it('loads exit exam tracks: English questions, a known department, every unit in a mock', () => {
        expect(exitTracks.length).toBeGreaterThanOrEqual(2);
        const keys = new Set(DEPARTMENTS.map((d) => d.key));
        for (const exit of exitTracks) {
            expect(keys.has(exit.department), exit.id).toBe(true);
            expect(exit.languages).toEqual(['en']);
            expect(exit.review).toBe('draft');
            expect(exit.questions.length).toBeGreaterThanOrEqual(60);
            expect(exit.mock.questions).toBeLessThanOrEqual(exit.questions.length);
            expect(exit.mock.questions).toBeGreaterThanOrEqual(exit.units.length);
        }
    });

    it('needs Amharic only where a track is written in it', () => {
        const english = { ...track, languages: ['en'] };
        const noAmharic = track.questions.map((q) => ({
            ...q,
            question: { en: q.question.en },
            options: q.options.map((o) => ({ en: o.en })),
            explanation: { en: q.explanation.en },
        }));
        expect(() => validateTrack(english, noAmharic)).not.toThrow();
        expect(() => validateTrack(track, noAmharic)).toThrow(/question needs en and am/);
        expect(() => validateTrack({ ...english, exam: 'exit', department: 'nursing' }, noAmharic)).toThrow(/id exit-<department>/);
    });

    it('rejects broken content', () => {
        const broken = [{ ...track.questions[0], unit: 'nope' }, { ...track.questions[1], options: track.questions[1].options.slice(0, 3) }];
        expect(() => validateTrack(track, broken)).toThrow(/unknown unit nope[\s\S]*needs 4 options/);
    });

    it('rates skills from recent answers', () => {
        const a = (correct, id = 'x') => ({ correct, prepId: id });
        expect(skillLevel([], 4)).toBe('not_started');
        expect(skillLevel([a(false), a(false), a(true)], 4)).toBe('attempted');
        expect(skillLevel([a(true)], 4)).toBe('familiar');
        expect(skillLevel([a(true, 'a'), a(true, 'b'), a(false, 'c'), a(true, 'c')], 4)).toBe('proficient');
        expect(skillLevel([a(true, 'a'), a(true, 'b'), a(true, 'c')], 4)).toBe('mastered');
        // Old mistakes stop counting once the last six answers are right
        expect(skillLevel([a(false), a(false), ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => a(true, id))], 6)).toBe('mastered');
    });

    it('spreads a mock exam over every unit', () => {
        const allocation = mockAllocation(track, 25);
        expect([...allocation.values()].reduce((s, n) => s + n, 0)).toBe(25);
        expect([...allocation.values()].every((n) => n >= 1)).toBe(true);
    });
});

describe('exam prep API', () => {
    it('shows a fresh track home', async () => {
        const { auth } = await registerUser();
        const res = await api.get('/api/prep/driving').set(auth);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ id: 'driving', title: "Driver's license", started: false, readiness: 0, nextUnit: 'signs', answeredToday: 0, streak: 0, review: 'draft' });
        expect(res.body.data.units).toHaveLength(8);
        expect(res.body.data.units[0].skills.every((s) => s.level === 'not_started')).toBe(true);
        expect(res.body.data.mock).toMatchObject({ questions: 25, minutes: 25, count: 0, inProgress: null });
        expect((await api.get('/api/prep/nope').set(auth)).status).toBe(404);
        expect((await api.get('/api/prep/driving')).status).toBe(401);
    });

    it('practises a unit with instant feedback and tracks mastery, outside the general lists', async () => {
        const { auth } = await registerUser();
        const start = await api.post('/api/prep/driving/practice').set(auth).send({});
        expect(start.status).toBe(201);
        const { quizId, attemptId } = start.body.data;

        const attempt = await api.get(`/api/quizzes/attempts/${attemptId}`).set(auth);
        expect(attempt.body.data).toMatchObject({ mode: 'practice', prep: { track: 'driving', kind: 'practice', unit: 'signs' } });
        const questions = attempt.body.data.questions;
        expect(questions).toHaveLength(track.practiceSize);
        expect(questions.every((q) => q.unit === 'signs' && q.correctAnswer === undefined)).toBe(true);
        expect(questions.some((q) => q.image)).toBe(true);

        // Answer everything correctly
        for (const q of questions) {
            const right = bankQuestion(q).options[0].en;
            const res = await answer(auth, attemptId, q.index, right);
            expect(res.body.data).toMatchObject({ grade: 'correct', correctAnswer: right });
        }

        const home = (await api.get('/api/prep/driving').set(auth)).body.data;
        expect(home).toMatchObject({ started: true, answeredToday: track.practiceSize, streak: 1 });
        expect(home.readiness).toBeGreaterThan(0);
        expect(home.units[0].skills.some((s) => s.level !== 'not_started')).toBe(true);

        // The track's quizzes and hidden document stay off the general lists and dashboard
        expect((await api.get('/api/quizzes').set(auth)).body.data).toHaveLength(0);
        expect((await api.get('/api/documents').set(auth)).body.data).toHaveLength(0);
        const dashboard = (await api.get('/api/progress/dashboard').set(auth)).body.data;
        expect(dashboard.overview).toMatchObject({ totalDocuments: 0, totalQuizzes: 0 });
        expect(dashboard.overview.studyStreak).toBe(1);
        expect((await api.get(`/api/quizzes/quiz/${quizId}`).set(auth)).status).toBe(200);
    });

    it('practises a chosen unit and serves Amharic to Amharic users', async () => {
        const { auth } = await registerUser({ language: 'am' });
        const start = await api.post('/api/prep/driving/practice').set(auth).send({ unit: 'vehicle' });
        const attempt = (await api.get(`/api/quizzes/attempts/${start.body.data.attemptId}`).set(auth)).body.data;
        expect(attempt.questions.every((q) => q.unit === 'vehicle')).toBe(true);
        expect(attempt.questions.every((q) => bankQuestion(q, 'am'))).toBe(true);
        expect(attempt.title).toMatch(/ልምምድ/);
        expect((await api.post('/api/prep/driving/practice').set(auth).send({ unit: 'nope' })).status).toBe(400);
    });

    it('runs a timed mock exam over every unit, resumes it, and breaks results down by unit', async () => {
        const { auth } = await registerUser();
        const first = await api.post('/api/prep/driving/mock').set(auth);
        expect(first.status).toBe(201);
        const { quizId, attemptId } = first.body.data;

        const again = await api.post('/api/prep/driving/mock').set(auth);
        expect(again.body.data).toMatchObject({ attemptId, resumed: true });

        const attempt = (await api.get(`/api/quizzes/attempts/${attemptId}`).set(auth)).body.data;
        expect(attempt).toMatchObject({ mode: 'exam', timeLimitSec: 25 * 60, prep: { kind: 'mock' } });
        expect(attempt.questions).toHaveLength(25);
        expect(new Set(attempt.questions.map((q) => q.unit)).size).toBe(8);

        // Get the road-sign questions right and everything else wrong
        for (const q of attempt.questions) {
            const bank = bankQuestion(q);
            const response = q.unit === 'signs' ? bank.options[0].en : bank.options[1].en;
            await answer(auth, attemptId, q.index, response);
        }
        const done = await api.post(`/api/quizzes/attempts/${attemptId}/submit`).set(auth);
        expect(done.status).toBe(200);
        const signs = done.body.data.units.find((u) => u.id === 'signs');
        expect(signs.correct).toBe(signs.total);
        expect(done.body.data.units.filter((u) => u.id !== 'signs').every((u) => u.correct === 0)).toBe(true);

        const home = (await api.get('/api/prep/driving').set(auth)).body.data;
        expect(home.mock).toMatchObject({ count: 1, inProgress: null, last: { quizId, attemptId } });
        expect(home.mock.lastScore).toBe(Math.round((100 * signs.total) / 25));
        // Signs answered well, so the next unit to study moves on
        expect(home.nextUnit).not.toBe(null);
    });

    it('takes reports about questions, once per student and question', async () => {
        const owner = await registerUser();
        const other = await registerUser();
        const { quizId } = (await api.post('/api/prep/driving/practice').set(owner.auth).send({})).body.data;

        const report = (auth, body) => api.post('/api/prep/driving/report').set(auth).send({ quizId, questionIndex: 0, ...body });
        expect((await report(owner.auth, { reason: 'unclear', note: 'Which side?' })).status).toBe(201);
        expect((await report(owner.auth, { reason: 'translation' })).status).toBe(201);
        expect(await PrepReport.countDocuments({ userId: owner.user.id })).toBe(1);
        expect((await PrepReport.findOne({ userId: owner.user.id })).reason).toBe('translation');

        expect((await report(owner.auth, { reason: 'spam' })).status).toBe(400);
        expect((await report(other.auth, { reason: 'unclear' })).status).toBe(404);
    });

    it('counts only answered questions towards the goal, streak and mastery', async () => {
        const { auth } = await registerUser();
        const { attemptId } = (await api.post('/api/prep/driving/mock').set(auth)).body.data;
        const [first] = (await api.get(`/api/quizzes/attempts/${attemptId}`).set(auth)).body.data.questions;
        await answer(auth, attemptId, first.index, bankQuestion(first).options[0].en);

        // Submitting grades the 24 blanks as incorrect: they count in the score...
        const done = await api.post(`/api/quizzes/attempts/${attemptId}/submit`).set(auth);
        expect(done.status).toBe(200);
        expect(done.body.data.score).toBe(4);

        // ...but they aren't answers, so they don't fill the daily goal or mark skills as attempted
        const home = (await api.get('/api/prep/driving').set(auth)).body.data;
        expect(home).toMatchObject({ answeredToday: 1, streak: 1 });
        const touched = home.units.flatMap((u) => u.skills).filter((s) => s.level !== 'not_started');
        expect(touched.map((s) => s.id)).toEqual([bankQuestion(first).skill]);
    });

    it('turns missed sign questions into cards that keep their picture', async () => {
        const { auth } = await registerUser();
        const size = track.practiceSize;
        track.practiceSize = 50; // every sign question in one session
        let attemptId;
        try {
            ({ attemptId } = (await api.post('/api/prep/driving/practice').set(auth).send({ unit: 'signs' })).body.data);
        } finally {
            track.practiceSize = size;
        }
        const signs = track.questions.filter((q) => q.unit === 'signs');
        const sameText = signs.filter((q) => q.question.en === 'What does this sign mean?');
        expect(sameText.length).toBeGreaterThan(1);

        await api.post(`/api/quizzes/attempts/${attemptId}/submit`).set(auth);
        const made = await api.post(`/api/quizzes/attempts/${attemptId}/cards`).set(auth).send({});
        expect(made.status).toBe(201);
        // Same question text, different picture: still one card each
        expect(made.body.data).toMatchObject({ added: signs.length, total: signs.length });
        const again = await api.post(`/api/quizzes/attempts/${attemptId}/cards`).set(auth).send({});
        expect(again.body.data).toMatchObject({ added: 0, total: signs.length });

        // The daily review shows the picture with the question
        const queue = (await api.get(`/api/review/queue?deckId=${made.body.data.deckId}`).set(auth)).body.data;
        const pictured = queue.cards.filter((c) => c.question === 'What does this sign mean?');
        expect(pictured).toHaveLength(sameText.length);
        expect(new Set(pictured.map((c) => c.image))).toEqual(new Set(sameText.map((q) => q.image)));
        expect(queue.cards.filter((c) => !c.image).length).toBe(signs.filter((q) => !q.image).length);
    });

    it('deletes reports along with the account', async () => {
        const { auth, user } = await registerUser();
        const { quizId } = (await api.post('/api/prep/driving/practice').set(auth).send({})).body.data;
        await api.post('/api/prep/driving/report').set(auth).send({ quizId, questionIndex: 0, reason: 'unclear' });
        expect(await PrepReport.countDocuments({ userId: user.id })).toBe(1);

        expect((await api.delete('/api/auth/account').set(auth).send({ password: 'secret123' })).status).toBe(200);
        expect(await PrepReport.countDocuments({ userId: user.id })).toBe(0);
    });

    it('lists the tracks there are questions for', async () => {
        const { auth } = await registerUser();
        const res = await api.get('/api/prep').set(auth);
        expect(res.status).toBe(200);
        expect(res.body.data).toContainEqual(expect.objectContaining({ id: 'driving', exam: 'driving', department: null, questionCount: track.questions.length }));
        for (const exit of exitTracks) {
            expect(res.body.data).toContainEqual(expect.objectContaining({ id: exit.id, exam: 'exit', department: exit.department, review: 'draft' }));
        }
        expect((await api.get('/api/prep')).status).toBe(401);
    });

    it('practises an exit exam in English, whatever the app language', async () => {
        const exit = exitTracks[0];
        const { auth } = await registerUser({ language: 'am' });
        const home = (await api.get(`/api/prep/${exit.id}`).set(auth)).body.data;
        expect(home).toMatchObject({ id: exit.id, exam: 'exit', department: exit.department, languages: ['en'], started: false });
        expect(home.title).toBe(exit.title.am);
        expect(home.mock).toMatchObject({ passMark: exit.mock.passMark, questions: exit.mock.questions });

        const { attemptId } = (await api.post(`/api/prep/${exit.id}/practice`).set(auth).send({})).body.data;
        const attempt = (await api.get(`/api/quizzes/attempts/${attemptId}`).set(auth)).body.data;
        expect(attempt.prep).toMatchObject({ track: exit.id, kind: 'practice', exam: 'exit', languages: ['en'], passMark: null });
        expect(attempt.questions).toHaveLength(exit.practiceSize);
        expect(attempt.questions.every((q) => exit.questions.some((b) => b.question.en === q.question))).toBe(true);
    });

    it('marks an exit mock exam against its pass mark', async () => {
        const exit = exitTracks[0];
        const { auth } = await registerUser();
        const { attemptId } = (await api.post(`/api/prep/${exit.id}/mock`).set(auth)).body.data;
        const attempt = (await api.get(`/api/quizzes/attempts/${attemptId}`).set(auth)).body.data;
        expect(attempt).toMatchObject({ mode: 'exam', timeLimitSec: exit.mock.minutes * 60, prep: { kind: 'mock', passMark: exit.mock.passMark } });
        expect(attempt.questions).toHaveLength(exit.mock.questions);
        expect(new Set(attempt.questions.map((q) => q.unit)).size).toBe(exit.units.length);
    });

    it('saves what the student is preparing for', async () => {
        const { auth } = await registerUser();
        const res = await api.put('/api/auth/profile').set(auth).send({ studyGoal: 'exit', examDepartment: 'computer-science' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ studyGoal: 'exit', examDepartment: 'computer-science' });
        expect((await api.put('/api/auth/profile').set(auth).send({ studyGoal: 'astronaut' })).status).toBe(400);
        expect((await api.put('/api/auth/profile').set(auth).send({ examDepartment: 'Bad Name!' })).status).toBe(400);
        const cleared = await api.put('/api/auth/profile').set(auth).send({ studyGoal: null });
        expect(cleared.body.data.studyGoal).toBe(null);
    });
});
