#!/usr/bin/env node
/**
 * Build the ready-made study library from openly licensed sources.
 *
 *   node --env-file=.env.local scripts/library/build.mjs [--only <slug>] [--force]
 *
 * For each topic in library/catalog.json:
 *  1. fetch the source article text from Wikipedia (CC BY-SA 4.0)
 *  2. write grounded study notes, a flashcard deck and a quiz with Gemini (English)
 *  3. translate notes, deck and quiz into Amharic
 * Output: library/content/<slug>.json (commit these; review before seeding).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateText, Output } from 'ai';
import { createGoogle } from '@ai-sdk/google';
import { z } from 'zod';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const catalog = JSON.parse(readFileSync(path.join(backendRoot, 'library/catalog.json'), 'utf8'));
const contentDir = path.join(backendRoot, 'library/content');

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const force = args.includes('--force');

// Tried in order; when a model is overloaded (503) or rate-limited we fall back to the next one
const MODEL_IDS = (process.env.LIBRARY_MODELS || 'gemini-3.5-flash,gemini-3.6-flash,gemini-3.5-flash-lite').split(',');
const PAUSE_MS = parseInt(process.env.LIBRARY_PAUSE_MS, 10) || 3000; // spacing between calls (free-tier rate limits)
const google = createGoogle({ apiKey: process.env.CONTENT_GEMINI_API_KEY || process.env.GEMINI_API_KEY });
let modelIndex = 0;
const modelsUsed = new Set();
const USER_AGENT = 'GobezLibraryBuilder/1.0 (https://gobez-study.vercel.app; educational, non-commercial)';

const AUDIENCE_GUIDE = {
    'high-school': 'Ethiopian high-school students (grades 9-12) preparing for national exams. Use clear, simple English and short sentences.',
    university: 'first-year university students. Be precise and use the correct technical vocabulary, explained the first time it appears.',
    general: 'adult learners with no special background. Keep it practical and jargon-free.',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Retry transient AI failures with backoff, falling back to the next model when one is overloaded. */
const withRetry = async (label, fn) => {
    for (let attempt = 1; ; attempt++) {
        const modelId = MODEL_IDS[modelIndex];
        try {
            const result = await fn(google(modelId));
            modelsUsed.add(modelId);
            return result;
        } catch (error) {
            const status = error?.statusCode ?? error?.lastError?.statusCode;
            const unavailable = status === 404 || /no longer available|not found/i.test(error?.message || '');
            const transient = !status || status === 408 || status === 429 || status >= 500;
            if ((!transient && !unavailable) || attempt >= 8) throw error;
            if ((unavailable || status === 503 || status === 429) && modelIndex < MODEL_IDS.length - 1) {
                modelIndex += 1;
                console.warn(`    ${label}: ${modelId} unavailable (${status}) — switching to ${MODEL_IDS[modelIndex]}`);
                continue;
            }
            const wait = Math.min(60000, 5000 * 2 ** Math.min(attempt - 1, 4));
            console.warn(`    ${label}: ${status || error.message} — retrying in ${wait / 1000}s`);
            await sleep(wait);
        }
    }
};

const SKIP_SECTIONS = /^(See also|References|Notes|Citations|Footnotes|External links|Further reading|Bibliography|Sources|Works cited|Gallery)$/i;

/** Plain-text article from Wikipedia, trimmed of reference sections, headings as Markdown. */
const fetchWikipedia = async (title) => {
    const url = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({
        action: 'query', format: 'json', formatversion: '2', redirects: '1',
        prop: 'extracts|info|revisions', explaintext: '1', exsectionformat: 'wiki',
        inprop: 'url', rvprop: 'ids', titles: title,
    }).forEach(([k, v]) => url.searchParams.set(k, v));

    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Wikipedia ${res.status} for "${title}"`);
    const page = (await res.json()).query?.pages?.[0];
    if (!page || page.missing || !page.extract) throw new Error(`Wikipedia page not found: "${title}"`);

    const kept = [];
    let skipping = false;
    for (const line of page.extract.split('\n')) {
        const heading = line.match(/^(=+)\s*(.+?)\s*=+$/);
        if (heading) {
            const level = heading[1].length;
            if (level === 2) skipping = SKIP_SECTIONS.test(heading[2]);
            if (!skipping) kept.push(`${'#'.repeat(Math.min(level, 4))} ${heading[2]}`);
            continue;
        }
        if (!skipping) kept.push(line);
    }
    const text = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 45000);

    return {
        text,
        title: page.title,
        url: page.fullurl,
        revisionId: page.revisions?.[0]?.revid,
    };
};

const difficulty = z.enum(['easy', 'medium', 'hard']).catch('medium');

const notesSchema = z.object({
    summary: z.string().describe('One or two sentences saying what the learner will understand after studying this'),
    notes: z.string().describe('Study notes in Markdown'),
});
const cardsSchema = z.object({
    flashcards: z.array(z.object({ question: z.string(), answer: z.string(), difficulty })),
});
const quizSchema = z.object({
    questions: z.array(z.object({
        question: z.string(),
        options: z.array(z.string()).describe('Exactly 4 distinct options'),
        correctOptionIndex: z.number().int(),
        explanation: z.string(),
        difficulty,
    })),
});

const ask = (label, schema, prompt, maxOutputTokens = 8192) =>
    withRetry(label, async (model) => {
        const { output } = await generateText({
            model, temperature: 0.3, maxOutputTokens, maxRetries: 1, output: Output.object({ schema }), prompt,
        });
        await sleep(PAUSE_MS);
        return output;
    });

const toQuiz = (questions) =>
    questions
        .map((q) => {
            const options = q.options.map((o) => String(o).trim());
            return {
                question: q.question.trim(),
                options,
                correctAnswer: options[q.correctOptionIndex],
                explanation: q.explanation.trim(),
                difficulty: q.difficulty,
            };
        })
        .filter((q) => q.question && q.options.length === 4 && new Set(q.options).size === 4 && q.correctAnswer);

async function buildTopic(topic) {
    console.log(`• ${topic.slug} — ${topic.source}`);
    modelsUsed.clear();
    modelIndex = 0; // try the preferred model again for each topic
    const source = await fetchWikipedia(topic.source);
    const audience = AUDIENCE_GUIDE[topic.audience];
    const grounded = `Use ONLY facts stated in the source text below; do not add facts from elsewhere.\n\nSOURCE TEXT (from Wikipedia, "${source.title}"):\n${source.text}`;

    const notes = await ask('notes', notesSchema, `You are an excellent teacher writing study notes on "${topic.title}" (${topic.subject}) for ${audience}
Write 700-1100 words of Markdown with this structure:
## Overview (2-3 sentences)
## Key ideas (3-6 short ### subsections explaining the core concepts in order, with bullet points where helpful)
## Key terms (a bulleted glossary: **term** — definition)
## Example (one concrete worked example or real-world illustration, if the source supports it)
## Remember (5 bullet points to revise before an exam)
Do not include a top-level # title. Do not mention Wikipedia or "the source text".
${grounded}`);

    const cards = await ask('cards', cardsSchema, `Create exactly 12 study flashcards on "${topic.title}" for ${audience}
Cover the most important definitions, concepts and facts. Questions must be self-contained; answers 1-2 sentences. Mix easy, medium and hard.
${grounded}`);

    const quiz = await ask('quiz', quizSchema, `Create exactly 8 multiple-choice questions on "${topic.title}" for ${audience}
Each has exactly 4 distinct, plausible options and exactly one correct answer (correctOptionIndex is 0-based). Vary the position of the correct option. Explain briefly why the answer is correct. Mix easy, medium and hard; test understanding, not trivia.
${grounded}`);

    const enCards = cards.flashcards.filter((c) => c.question?.trim() && c.answer?.trim()).slice(0, 12);
    const enQuiz = toQuiz(quiz.questions).slice(0, 8);
    if (enCards.length < 8 || enQuiz.length < 5) throw new Error(`too few valid cards (${enCards.length}) or questions (${enQuiz.length})`);

    // Amharic translations (structure preserved so answers still match options)
    const amHeader = await ask('am meta+notes', z.object({ title: z.string(), subject: z.string(), summary: z.string(), notes: z.string() }),
        `Translate this study material into Amharic (Ge'ez script) for Ethiopian students. Natural, clear Amharic; keep Markdown formatting, headings and bullets; keep technical terms and formulas, adding the English term in parentheses after the Amharic where helpful.
${JSON.stringify({ title: topic.title, subject: topic.subject, summary: notes.summary, notes: notes.notes })}`, 12000);

    const amCards = await ask('am cards', cardsSchema, `Translate these flashcards into Amharic (Ge'ez script). Keep the same order and difficulty; keep technical terms with the English term in parentheses where helpful.
${JSON.stringify({ flashcards: enCards })}`);

    const amQuizRaw = await ask('am quiz', quizSchema, `Translate this quiz into Amharic (Ge'ez script). Keep the same order, the same option order and the same correctOptionIndex for every question; keep technical terms with the English term in parentheses where helpful.
${JSON.stringify({ questions: enQuiz.map((q) => ({ ...q, correctOptionIndex: q.options.indexOf(q.correctAnswer), correctAnswer: undefined })) })}`);
    const amQuiz = toQuiz(amQuizRaw.questions);

    const words = notes.notes.split(/\s+/).length;
    const item = {
        slug: topic.slug,
        audience: topic.audience,
        subject: { en: topic.subject, am: amHeader.subject },
        title: { en: topic.title, am: amHeader.title },
        summary: { en: notes.summary, am: amHeader.summary },
        notes: { en: notes.notes, am: amHeader.notes },
        cards: { en: enCards, am: amCards.flashcards.length === enCards.length ? amCards.flashcards : enCards },
        quiz: { en: enQuiz, am: amQuiz.length === enQuiz.length ? amQuiz : enQuiz },
        estimatedMinutes: Math.max(5, Math.round(words / 180) + 5),
        source: {
            title: source.title,
            url: source.url,
            revisionId: source.revisionId,
            publisher: 'Wikipedia',
            license: 'CC BY-SA 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        },
        sourceText: source.text,
        generated: { models: [...modelsUsed], at: new Date().toISOString() },
    };
    writeFileSync(path.join(contentDir, `${topic.slug}.json`), JSON.stringify(item, null, 2) + '\n');
    console.log(`  ✓ ${enCards.length} cards, ${enQuiz.length} questions, ~${item.estimatedMinutes} min`);
}

const topics = catalog.topics.filter((t) => !only || t.slug === only);
const failures = [];
for (const [index, topic] of topics.entries()) {
    const file = path.join(contentDir, `${topic.slug}.json`);
    if (existsSync(file) && !force) {
        console.log(`• ${topic.slug} — already built, skipping`);
        continue;
    }
    try {
        await buildTopic({ ...topic, order: index });
    } catch (error) {
        console.error(`  ✗ ${topic.slug}: ${error.message}`);
        failures.push(topic.slug);
    }
}
console.log(failures.length ? `\nFailed: ${failures.join(', ')}` : '\nAll topics built.');
process.exit(failures.length ? 1 : 0);
