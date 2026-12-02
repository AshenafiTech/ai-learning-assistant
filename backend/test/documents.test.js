import { describe, it, expect } from 'vitest';
import { api, registerUser, createDocument, putFakeBlob, makePdf } from './helpers.js';
import Flashcard from '../models/Flashcard.js';

const tokenRequest = (pathname) => ({
    type: 'blob.generate-client-token',
    payload: { pathname, clientPayload: null, multipart: false },
});

describe('documents', () => {
    it('issues upload tokens only for PDFs', async () => {
        const { auth } = await registerUser();

        const ok = await api.post('/api/documents/upload-token').set(auth).send(tokenRequest('documents/notes.pdf'));
        expect(ok.status).toBe(200);
        expect(ok.body.options.allowedContentTypes).toEqual(['application/pdf']);
        expect(ok.body.options.addRandomSuffix).toBe(true);

        const bad = await api.post('/api/documents/upload-token').set(auth).send(tokenRequest('documents/evil.txt'));
        expect(bad.status).toBe(400);

        const outside = await api.post('/api/documents/upload-token').set(auth).send(tokenRequest('other/notes.pdf'));
        expect(outside.status).toBe(400);
    });

    it('rejects files that are not in our Blob store', async () => {
        const { auth } = await registerUser();
        const res = await api.post('/api/documents').set(auth)
            .send({ title: 'x', fileUrl: 'https://evil.example.com/documents/x.pdf', fileName: 'x.pdf' });
        expect(res.status).toBe(400);
    });

    it('extracts text, lists, reads and deletes a document', async () => {
        const { auth } = await registerUser();
        const { document, fileUrl } = await createDocument(auth);
        expect(document.status).toBe('ready');
        expect(document.extractedText).toBeUndefined();

        const list = await api.get('/api/documents').set(auth);
        expect(list.status).toBe(200);
        expect(list.body.data).toHaveLength(1);
        expect(list.body.data[0].flashcardSetCount).toBe(0);

        const one = await api.get(`/api/documents/${document._id}`).set(auth);
        expect(one.status).toBe(200);
        expect(one.body.data.fileAvailable).toBe(true);
        expect(one.body.data.extractedText).toBeUndefined();   // large field no longer sent

        expect((await api.get('/api/documents/not-an-id').set(auth)).status).toBe(404);

        const del = await api.delete(`/api/documents/${document._id}`).set(auth);
        expect(del.status).toBe(200);
        expect(globalThis.__blob.deleted).toContain(fileUrl);
        expect((await api.get('/api/documents').set(auth)).body.data).toHaveLength(0);
    });

    it('rejects PDFs without selectable text and removes the upload', async () => {
        const { auth } = await registerUser();
        const fileUrl = putFakeBlob('empty.pdf', makePdf([[]]));
        const res = await api.post('/api/documents').set(auth).send({ title: 'Empty', fileUrl, fileName: 'empty.pdf' });
        expect(res.status).toBe(422);
        expect(globalThis.__blob.deleted).toContain(fileUrl);
    });

    it("doesn't let one user see or delete another user's document", async () => {
        const alice = await registerUser();
        const bob = await registerUser();
        const { document } = await createDocument(alice.auth);

        expect((await api.get(`/api/documents/${document._id}`).set(bob.auth)).status).toBe(404);
        expect((await api.delete(`/api/documents/${document._id}`).set(bob.auth)).status).toBe(404);
        expect((await api.get('/api/documents').set(bob.auth)).body.data).toHaveLength(0);
    });

    it('cascades deletes to generated study material', async () => {
        const { auth } = await registerUser();
        const { document } = await createDocument(auth);
        const gen = await api.post('/api/ai/generate-flashcards').set(auth).send({ documentId: document._id, count: 3 });
        expect(gen.status).toBe(201);

        await api.delete(`/api/documents/${document._id}`).set(auth);
        expect(await Flashcard.countDocuments({ documentId: document._id })).toBe(0);
    });

    it('paginates the document list', async () => {
        const { auth } = await registerUser();
        await createDocument(auth, { title: 'One' });
        await createDocument(auth, { title: 'Two' });
        const page = await api.get('/api/documents?limit=1&page=2').set(auth);
        expect(page.body.data).toHaveLength(1);
        expect(page.body.page).toBe(2);
    });
});
