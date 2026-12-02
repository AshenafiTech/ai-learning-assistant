import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { api, registerUser, createDocument, aiMock } from './helpers.js';
import Document from '../models/Document.js';
import StudyAsset from '../models/StudyAsset.js';
import { chunkPages, rankChunks, selectContext, tokenize } from '../utils/textChunker.js';
import { citedIds, citedSources, stripCitations, toSources } from '../utils/citations.js';

let auth;
let documentId;

beforeEach(async () => {
    ({ auth } = await registerUser());
    ({ document: { _id: documentId } } = await createDocument(auth));
});

afterEach(() => {
    aiMock.fail = null;
});

const userMessage = (id, text) => ({ id, role: 'user', parts: [{ type: 'text', text }] });

/** POST a streamed chat request and parse the server-sent UI message chunks. */
const streamChat = async (body) => {
    const res = await api.post('/api/ai/chat/stream').set(auth).send({ documentId, ...body })
        .buffer(true).parse((response, done) => {
            let raw = '';
            response.on('data', (chunk) => { raw += chunk; });
            response.on('end', () => done(null, raw));
        });
    const chunks = String(res.body)
        .split('\n')
        .filter((line) => line.startsWith('data: ') && line !== 'data: [DONE]')
        .map((line) => JSON.parse(line.slice(6)));
    const text = chunks.filter((c) => c.type === 'text-delta').map((c) => c.delta).join('');
    const sources = chunks.filter((c) => c.type === 'data-sources').map((c) => c.data.sources);
    return { res, chunks, text, sources };
};

const chatUsage = async () => (await api.get('/api/usage').set(auth)).body.data.kinds.chat.used;

describe('page-aware documents', () => {
    it('chunks uploaded PDFs by page', async () => {
        const doc = await Document.findById(documentId).lean();
        expect(doc.pageCount).toBe(2);
        expect(doc.chunks.map((c) => c.pageNumber)).toEqual([1, 2]);
        expect(doc.chunks[1].content).toMatch(/Threads of the same process share memory/);
    });
});

describe('streaming chat with citations', () => {
    it('streams an answer with cited pages and supporting quotes', async () => {
        const { res, chunks, text, sources } = await streamChat({ message: userMessage('q1', 'What do threads share?') });
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/text\/event-stream/);
        expect(chunks[0]).toMatchObject({ type: 'start' });
        expect(chunks.at(-1)).toMatchObject({ type: 'finish' });
        expect(text).toMatch(/share memory and open files \*\* \[S2\]|share memory and open files\*\* \[S2\]/);

        // First the candidate excerpts, then only the cited ones with a verbatim supporting quote
        expect(sources[0].map((s) => s.id)).toEqual(['S1', 'S2']);
        const cited = sources.at(-1);
        expect(cited.map((s) => s.id)).toEqual(['S2', 'S1']);
        expect(cited[0]).toMatchObject({ page: 2, chunkIndex: 1 });
        expect(cited[0].quote).toMatch(/Threads of the same process share memory and open files\./);
        expect(cited[1]).toMatchObject({ page: 1 });

        // The prompt gave the model page-labelled sources
        expect(aiMock.prompts.at(-1)).toMatch(/<source id="S1" page="1">/);
        expect(aiMock.prompts.at(-1)).toMatch(/<source id="S2" page="2">/);

        const history = await api.get(`/api/ai/chat-history/${documentId}`).set(auth);
        expect(history.body.data).toHaveLength(2);
        expect(history.body.data[0]).toMatchObject({ id: 'q1', role: 'user', content: 'What do threads share?' });
        expect(history.body.data[1].sources.map((s) => s.page)).toEqual([2, 1]);
    });

    it('replaces an earlier attempt when the same question is retried or regenerated', async () => {
        await streamChat({ message: userMessage('q1', 'What do threads share?') });
        await streamChat({ message: userMessage('q2', 'And processes?') });
        await streamChat({ message: userMessage('q2', 'And processes?') });
        const history = await api.get(`/api/ai/chat-history/${documentId}`).set(auth);
        expect(history.body.data.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant']);
        // Earlier turns go back to the model without citation markers
        expect(aiMock.prompts.at(-1)).toMatch(/share memory and open files\*\*\./);
    });

    it('reports AI failures in the stream, refunds quota and forgets the question', async () => {
        const before = await chatUsage();
        aiMock.fail = Object.assign(new Error('quota exceeded'), { statusCode: 429 });
        const { res, chunks } = await streamChat({ message: userMessage('q1', 'What is a thread?') });
        expect(res.status).toBe(200);
        expect(chunks.find((c) => c.type === 'error').errorText).toMatch(/busy/i);
        await new Promise((resolve) => setTimeout(resolve, 50)); // refund is fire-and-forget
        expect(await chatUsage()).toBe(before);
        const history = await api.get(`/api/ai/chat-history/${documentId}`).set(auth);
        expect(history.body.data).toHaveLength(0);
    });

    it('validates input and ownership', async () => {
        expect((await api.post('/api/ai/chat/stream').set(auth).send({ documentId })).status).toBe(400);
        const long = 'x'.repeat(4001);
        expect((await api.post('/api/ai/chat/stream').set(auth).send({ documentId, text: long })).status).toBe(400);
        const other = await registerUser();
        const res = await api.post('/api/ai/chat/stream').set(other.auth).send({ documentId, text: 'hi' });
        expect(res.status).toBe(404);
    });

    it('returns sources from the non-streaming endpoint and clears the chat', async () => {
        const res = await api.post('/api/ai/chat').set(auth).send({ documentId, question: 'What do threads share?' });
        expect(res.status).toBe(200);
        expect(res.body.data.sources.map((s) => s.page)).toEqual([2, 1]);

        const cleared = await api.delete(`/api/ai/chat-history/${documentId}`).set(auth);
        expect(cleared.status).toBe(200);
        expect((await api.get(`/api/ai/chat-history/${documentId}`).set(auth)).body.data).toHaveLength(0);
    });

    it('handles many questions at once without losing messages', async () => {
        await Promise.all(Array.from({ length: 5 }, (_, i) =>
            api.post('/api/ai/chat').set(auth).send({ documentId, question: `Question ${i}?` })));
        const history = await api.get(`/api/ai/chat-history/${documentId}`).set(auth);
        expect(history.body.data).toHaveLength(10);
    });
});

describe('saved summaries', () => {
    it('saves the summary and removes it with the document', async () => {
        expect((await api.get(`/api/ai/summary/${documentId}`).set(auth)).body.data).toBeNull();
        await api.post('/api/ai/generate-summary').set(auth).send({ documentId });
        const saved = await api.get(`/api/ai/summary/${documentId}`).set(auth);
        expect(saved.body.data).toMatchObject({ language: 'en' });
        expect(saved.body.data.summary).toMatch(/process/);

        await api.delete(`/api/documents/${documentId}`).set(auth);
        expect(await StudyAsset.countDocuments({ documentId })).toBe(0);
    });
});

describe('retrieval', () => {
    const chunks = chunkPages([
        'Photosynthesis converts light energy into chemical energy in plants.',
        'Mitochondria release energy through cellular respiration.',
        'ሴሎች የሕይወት መሠረታዊ አሃዶች ናቸው። እያንዳንዱ ሴል ሽፋን አለው።',
        'ፎቶሲንተሲስ በቅጠሎች ውስጥ ይካሄዳል።',
    ]);

    it('ranks English with simple stemming', () => {
        expect(tokenize('Threads are running')).toEqual(['thread', 'runn']);
        expect(rankChunks(chunks, 'How do plants convert light?')[0].chunk.pageNumber).toBe(1);
    });

    it('matches Amharic words with attached prefixes and suffixes', () => {
        // "በሴል" (in a cell) should find the page about ሴሎች / ሴል
        expect(rankChunks(chunks, 'በሴል ውስጥ ምን አለ?')[0].chunk.pageNumber).toBe(3);
        expect(rankChunks(chunks, 'ፎቶሲንተሲስ የት ይካሄዳል?')[0].chunk.pageNumber).toBe(4);
    });

    it('sends short documents whole and long ones within a budget, in reading order', () => {
        expect(selectContext(chunks, 'anything')).toHaveLength(4);
        const long = chunkPages(Array.from({ length: 60 }, (_, i) =>
            `Page ${i + 1}. ${'Filler text about general topics. '.repeat(60)}${i === 41 ? 'The Krebs cycle happens in mitochondria.' : ''}`));
        const picked = selectContext(long, 'Where does the Krebs cycle happen?', { shortDocumentChars: 10000, budgetChars: 6000 });
        expect(picked.reduce((n, c) => n + c.content.length, 0)).toBeLessThanOrEqual(6000);
        expect(picked.map((c) => c.pageNumber)).toContain(42);
        expect(picked.map((c) => c.chunkIndex)).toEqual([...picked.map((c) => c.chunkIndex)].sort((a, b) => a - b));

        // No shared words (e.g. an Amharic question about English notes): as much of the document as fits
        const crossLingual = selectContext(long, 'የክሬብስ ዑደት የት ይካሄዳል?', { shortDocumentChars: 10000, wholeDocumentChars: 30000 });
        const size = crossLingual.reduce((n, c) => n + c.content.length, 0);
        expect(size).toBeGreaterThan(20000);
        expect(size).toBeLessThanOrEqual(30000);
    });

    it('parses citations and ignores ids that do not exist', () => {
        expect(citedIds('A [S1]. B [S2][S3]. C [S1, S4].')).toEqual(['S1', 'S2', 'S3', 'S4']);
        expect(stripCitations('A thread [S1]. Done [S2, S3].')).toBe('A thread. Done.');
        const sources = toSources(chunks.slice(0, 2));
        const cited = citedSources('Plants make chemical energy from light [S1]. Made up [S7].', sources);
        expect(cited).toHaveLength(1);
        expect(cited[0].quote).toBe('Photosynthesis converts light energy into chemical energy in plants.');
    });
});

describe('citation quotes', () => {
    it('replaces symbol-font bullets', () => {
        const [source] = toSources([{ content: 'Threads \uF0A7 share memory with their process.', chunkIndex: 0, pageNumber: 1 }]);
        expect(citedSources('Threads share memory [S1].', [source])[0].quote).toBe('Threads • share memory with their process.');
    });

    it('quotes sentences, not Markdown headings', () => {
        const [source] = toSources([{ content: '## Photosynthetic membranes\nIn bacteria, light-gathering proteins sit in the cell membrane. Other text follows here.', chunkIndex: 0, pageNumber: 0 }]);
        const [cited] = citedSources('Bacteria keep light-gathering proteins in their membrane [S1].', [source]);
        expect(cited.quote).toBe('In bacteria, light-gathering proteins sit in the cell membrane. Other text follows here.');
    });
});
