// Runs before every test file: test env vars, fake Vercel Blob, isolated database.
import { vi, inject, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_teststore_secret';
process.env.RATE_LIMIT_DISABLED = '1';
process.env.GEMINI_API_KEY = 'test-key-not-used';
process.env.MONGODB_URI = `${inject('mongoUri').replace(/\/$/, '')}/test_${randomUUID().slice(0, 8)}`;

// In-memory stand-in for the Blob store (URL -> bytes), shared with tests via globalThis
globalThis.__blob = { files: new Map(), deleted: [] };

vi.mock('@vercel/blob', () => ({
    put: vi.fn(async (pathname, body, { contentType } = {}) => {
        const url = `https://teststore.public.blob.vercel-storage.com/${pathname.replace(/(\.\w+)$/, `-${randomUUID().slice(0, 8)}$1`)}`;
        globalThis.__blob.files.set(url, new Uint8Array(body));
        return { url, pathname, contentType };
    }),
    del: vi.fn(async (urls) => {
        for (const url of [].concat(urls)) {
            globalThis.__blob.deleted.push(url);
            globalThis.__blob.files.delete(url);
        }
    }),
}));

vi.mock('@vercel/blob/client', () => ({
    // Mirrors the real flow closely enough to exercise our onBeforeGenerateToken validation
    handleUpload: vi.fn(async ({ body, onBeforeGenerateToken }) => {
        const { pathname, clientPayload = null, multipart = false } = body?.payload || {};
        const options = await onBeforeGenerateToken(pathname, clientPayload, multipart);
        return { type: 'blob.generate-client-token', clientToken: 'test-client-token', options };
    }),
}));

// Serve fake blob URLs from memory; everything else uses the real fetch
const realFetch = globalThis.fetch;
vi.stubGlobal('fetch', async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const files = globalThis.__blob.files;
    if (files.has(url)) {
        return new Response(files.get(url), { status: 200, headers: { 'content-type': 'application/pdf' } });
    }
    if (url.includes('.public.blob.vercel-storage.com')) {
        return new Response('Not found', { status: 404 });
    }
    return realFetch(input, init);
});

let mongoose;
beforeAll(async () => {
    mongoose = (await import('mongoose')).default;
    const { default: connectDB } = await import('../config/db.js');
    await connectDB();
    // Build unique indexes before tests rely on them
    await Promise.all(Object.values(mongoose.models).map(model => model.syncIndexes()));
});

afterAll(async () => {
    await mongoose?.connection.dropDatabase().catch(() => {});
    await mongoose?.disconnect();
});
