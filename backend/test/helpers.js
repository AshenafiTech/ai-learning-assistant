import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { MockLanguageModelV4 } from 'ai/test';
import { simulateReadableStream } from 'ai';
import app from '../server.js';
import { setModelForTesting } from '../utils/aiService.js';

export const api = request(app);
export { app };

const escapePdfText = (text) => text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/**
 * Build a small valid PDF. Each entry in `pages` is an array of text lines.
 * @param {string[][]} pages
 * @returns {Uint8Array}
 */
export const makePdf = (pages) => {
    const objects = [];
    const pageIds = pages.map((_, i) => 4 + i * 2);
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
    pages.forEach((lines, i) => {
        const pageId = pageIds[i];
        const content = ['BT', '/F1 12 Tf', '14 TL', '72 720 Td',
            ...lines.map(line => `(${escapePdfText(line)}) Tj T*`), 'ET'].join('\n');
        objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageId + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`;
        objects[pageId + 1] = `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`;
    });

    let pdf = '%PDF-1.4\n';
    const offsets = [];
    for (let id = 1; id < objects.length; id++) {
        offsets[id] = Buffer.byteLength(pdf);
        pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
    }
    const xrefOffset = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
    for (let id = 1; id < objects.length; id++) {
        pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    return new Uint8Array(Buffer.from(pdf, 'latin1'));
};

export const SAMPLE_PAGES = [
    [
        'Processes and Threads',
        'A process is a program in execution with its own address space.',
        'The operating system schedules processes on the CPU.',
    ],
    [
        'A thread is the unit of execution inside a process.',
        'Threads of the same process share memory and open files.',
        'Context switching between threads is cheaper than between processes.',
    ],
];

/** Put bytes in the fake Blob store and return its public URL. */
export const putFakeBlob = (name, bytes) => {
    const url = `https://teststore.public.blob.vercel-storage.com/documents/${name.replace(/\.pdf$/, '')}-${randomUUID().slice(0, 8)}.pdf`;
    globalThis.__blob.files.set(url, bytes);
    return url;
};

/** Register a fresh user and return { token, user, email, password, auth }. */
export const registerUser = async (overrides = {}) => {
    const id = randomUUID().slice(0, 8);
    const body = {
        username: `user${id}`,
        email: `user${id}@example.com`,
        password: 'secret123',
        ...overrides,
    };
    const res = await api.post('/api/auth/register').send(body);
    if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
    const token = res.body.data.token;
    return {
        token,
        user: res.body.data.user,
        email: body.email,
        password: body.password,
        auth: { Authorization: `Bearer ${token}` },
    };
};

/** Upload a fake PDF and register it as a document. */
export const createDocument = async (auth, { title = 'Processes and Threads', pages = SAMPLE_PAGES } = {}) => {
    const fileUrl = putFakeBlob('lecture.pdf', makePdf(pages));
    const res = await api.post('/api/documents').set(auth).send({ title, fileUrl, fileName: 'lecture.pdf' });
    if (res.status !== 201) throw new Error(`create document failed: ${res.status} ${JSON.stringify(res.body)}`);
    return { document: res.body.data, fileUrl };
};

const usage = {
    inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 20, text: 20, reasoning: undefined },
};

// Controls for the mock model: set `fail` to make calls throw, read `prompts` to inspect requests
export const aiMock = { fail: null, prompts: [] };

const promptText = (prompt) =>
    prompt.map(m => (typeof m.content === 'string'
        ? m.content
        : m.content.map(part => part.text || '').join(' '))).join('\n');

const respond = (text) => {
    if (/educational flashcards/.test(text)) {
        const count = Number(text.match(/Create exactly (\d+)/)?.[1] || 3);
        return JSON.stringify({
            flashcards: Array.from({ length: count }, (_, i) => ({
                question: `What is concept ${i + 1}?`,
                answer: `Concept ${i + 1} is explained in the lecture.`,
                difficulty: ['easy', 'medium', 'hard'][i % 3],
            })),
        });
    }
    if (/quiz questions that test understanding/.test(text)) {
        const count = Number(text.match(/Create exactly (\d+)/)?.[1] || 3);
        const types = ['mcq', 'truefalse', 'short'].filter((t) => text.includes(`("${t}")`));
        const page = /\[Page 1\]/.test(text) ? 1 : null;
        return JSON.stringify({
            questions: Array.from({ length: count }, (_, i) => {
                const type = types[i % types.length] || 'mcq';
                const base = { type, question: `Question ${i + 1}?`, explanation: `Because of reason ${i + 1}.`, difficulty: 'medium', page };
                if (type === 'truefalse') return { ...base, isTrue: i % 2 === 0 };
                if (type === 'short') return { ...base, answer: 'Threads of a process share its memory and open files.' };
                return { ...base, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correctOptionIndex: i % 4 };
            }),
        });
    }
    if (/Grade a student's short answers/.test(text)) {
        const answers = [...text.matchAll(/#(\d+)\nQuestion:[^\n]*\nModel answer:[^\n]*\nStudent answer: ([^\n]*)/g)];
        return JSON.stringify({
            grades: answers.map(([, index, response]) => ({
                index: Number(index),
                grade: /memory/i.test(response) ? 'correct' : /thread/i.test(response) ? 'partial' : 'incorrect',
                feedback: `Feedback for answer ${index}.`,
            })),
        });
    }
    if (/Help them understand their mistake/.test(text)) {
        return 'Threads share their process memory [S1]. That is why the answer is correct [S1].';
    }
    if (/multiple-choice questions/.test(text)) {
        const count = Number(text.match(/Create exactly (\d+)/)?.[1] || 3);
        return JSON.stringify({
            questions: Array.from({ length: count }, (_, i) => ({
                question: `Question ${i + 1}?`,
                options: ['Alpha', 'Beta', 'Gamma', 'Delta'],
                correctOptionIndex: i % 4,
                explanation: `Because of reason ${i + 1}.`,
                difficulty: 'medium',
            })),
        });
    }
    if (/Write a study guide/.test(text)) {
        // Page 99 doesn't exist: the server must drop it
        return JSON.stringify({
            overview: 'Processes and threads: how programs run.',
            keyTerms: [
                { term: 'Process', definition: 'A program in execution with its own address space.', page: 1 },
                { term: 'Thread', definition: 'The unit of execution inside a process.', page: 99 },
                { term: '', definition: 'An empty term is dropped.', page: 1 },
            ],
            mainIdeas: [{ title: 'Threads share memory', points: ['Threads of a process share memory and open files.'], page: 2 }],
            examQuestions: [{ question: 'Why is a thread switch cheaper?', answer: 'Threads share their address space.', page: 2 }],
        });
    }
    if (/spoken audio overview/.test(text)) {
        // Markdown that a speech model would read out: the server strips it
        return `**Processes and threads.** ${'A process is a program in execution with its own memory, and its threads share that memory. '.repeat(4)}`;
    }
    if (/Make a mind map/.test(text)) {
        return JSON.stringify({
            central: 'Processes and threads',
            branches: [
                { label: 'Processes', page: 1, children: [{ label: 'Own address space', details: ['Scheduled by the OS'] }] },
                { label: 'Threads', page: 2, children: [{ label: 'Share memory', details: [] }, { label: 'Cheap switching', details: [] }] },
            ],
        });
    }
    if (/<source id="S2"/.test(text)) {
        return 'Threads of the same process **share memory and open files** [S2]. Each process has its own address space [S1].';
    }
    return 'A process is a program in execution; threads share its memory.';
};

/** Split a reply into a few stream deltas, like a real model. */
const streamOf = (text) => simulateReadableStream({
    initialDelayInMs: null,
    chunkDelayInMs: null,
    chunks: [
        { type: 'text-start', id: 't1' },
        ...text.match(/.{1,24}/gs).map((delta) => ({ type: 'text-delta', id: 't1', delta })),
        { type: 'text-end', id: 't1' },
        { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
    ],
});

export const mockModel = new MockLanguageModelV4({
    doGenerate: async (options) => {
        const text = promptText(options.prompt);
        aiMock.prompts.push(text);
        if (aiMock.fail) throw aiMock.fail;
        return {
            content: [{ type: 'text', text: respond(text) }],
            finishReason: { unified: 'stop', raw: undefined },
            usage,
            warnings: [],
        };
    },
    doStream: async (options) => {
        const text = promptText(options.prompt);
        aiMock.prompts.push(text);
        if (aiMock.fail) throw aiMock.fail;
        return { stream: streamOf(respond(text)) };
    },
});

setModelForTesting(mockModel);
