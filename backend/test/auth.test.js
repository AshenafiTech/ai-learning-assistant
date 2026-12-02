import { describe, it, expect, afterEach } from 'vitest';
import { api, registerUser, createDocument } from './helpers.js';
import User from '../models/User.js';
import Document from '../models/Document.js';

describe('auth', () => {
    it('rejects invalid registration input', async () => {
        const res = await api.post('/api/auth/register').send({ username: 'ab', email: 'bad', password: '1' });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/Username/);
    });

    it('registers and logs in with a case-insensitive email', async () => {
        const { email, password, user } = await registerUser({ language: 'am' });
        expect(user.language).toBe('am');

        const res = await api.post('/api/auth/login').send({ email: email.toUpperCase(), password });
        expect(res.status).toBe(200);
        expect(res.body.token).toBeTruthy();          // legacy top-level shape
        expect(res.body.data.user.username).toBe(user.username);
    });

    it('rejects duplicate emails', async () => {
        const { email } = await registerUser();
        const res = await api.post('/api/auth/register').send({ username: 'another1', email, password: 'secret123' });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('Email already registered');
    });

    it('rejects a wrong password with a generic message', async () => {
        const { email } = await registerUser();
        const res = await api.post('/api/auth/login').send({ email, password: 'wrong-pass' });
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Invalid email or password');
    });

    it('requires a token for protected routes', async () => {
        expect((await api.get('/api/documents')).status).toBe(401);
        expect((await api.get('/api/documents').set('Authorization', 'Bearer nonsense')).status).toBe(401);
    });

    it('updates profile, language and time zone', async () => {
        const { auth } = await registerUser();
        const res = await api.put('/api/auth/profile').set(auth).send({ language: 'am', timezone: 'Africa/Addis_Ababa' });
        expect(res.status).toBe(200);
        expect(res.body.data.language).toBe('am');
        expect(res.body.data.timezone).toBe('Africa/Addis_Ababa');

        const bad = await api.put('/api/auth/profile').set(auth).send({ language: 'fr' });
        expect(bad.status).toBe(400);
    });

    it('records the browser time zone from the X-Timezone header', async () => {
        const { auth, user } = await registerUser();
        await api.get('/api/auth/profile').set(auth).set('X-Timezone', 'Asia/Kolkata');
        expect((await User.findById(user.id)).timezone).toBe('Asia/Kolkata');

        await api.get('/api/auth/profile').set(auth).set('X-Timezone', 'Not/AZone');
        expect((await User.findById(user.id)).timezone).toBe('Asia/Kolkata');
    });

    it('changing the password revokes old tokens and returns a new one', async () => {
        const { auth, email } = await registerUser();

        const wrong = await api.post('/api/auth/change-password').set(auth).send({ currentPassword: 'nope', newPassword: 'abcdef' });
        expect(wrong.status).toBe(400);

        const res = await api.post('/api/auth/change-password').set(auth).send({ currentPassword: 'secret123', newPassword: 'newsecret1' });
        expect(res.status).toBe(200);
        const newToken = res.body.data.token;

        expect((await api.get('/api/auth/profile').set(auth)).status).toBe(401);
        expect((await api.get('/api/auth/profile').set('Authorization', `Bearer ${newToken}`)).status).toBe(200);
        expect((await api.post('/api/auth/login').send({ email, password: 'newsecret1' })).status).toBe(200);
    });

    it('deletes the account, its data and its files', async () => {
        const { auth, user } = await registerUser();
        const { fileUrl } = await createDocument(auth);

        const wrong = await api.delete('/api/auth/account').set(auth).send({ password: 'wrong' });
        expect(wrong.status).toBe(400);

        const res = await api.delete('/api/auth/account').set(auth).send({ password: 'secret123' });
        expect(res.status).toBe(200);
        expect(await User.findById(user.id)).toBeNull();
        expect(await Document.countDocuments({ userId: user.id })).toBe(0);
        expect(globalThis.__blob.deleted).toContain(fileUrl);
        expect((await api.get('/api/auth/profile').set(auth)).status).toBe(401);
    });

    describe('rate limiting', () => {
        afterEach(() => {
            process.env.RATE_LIMIT_DISABLED = '1';
        });

        it('blocks repeated failed logins but not other accounts', async () => {
            const { email } = await registerUser();
            const other = await registerUser();
            process.env.RATE_LIMIT_DISABLED = '0';

            for (let i = 0; i < 10; i++) {
                expect((await api.post('/api/auth/login').send({ email, password: 'wrong-pass' })).status).toBe(401);
            }
            const blocked = await api.post('/api/auth/login').send({ email, password: 'secret123' });
            expect(blocked.status).toBe(429);

            const unaffected = await api.post('/api/auth/login').send({ email: other.email, password: other.password });
            expect(unaffected.status).toBe(200);
        });
    });
});
