#!/usr/bin/env node
/**
 * (Re)translate the library's Amharic content safely.
 *
 *   node --env-file=.env.local scripts/library/translate-am.mjs [--only <slug>] [--force]
 *
 * Works in small units (summary, each notes section, a few cards or questions at a time) and
 * validates every unit: Amharic must be written in Ge'ez script, and any character outside
 * Ge'ez/ASCII must also appear in the English source (e.g. π, θ, ∞). Failed units are retried.
 * Titles and subjects come from the human-reviewed library/amharic-names.json.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateText, Output } from 'ai';
import { createGoogle } from '@ai-sdk/google';
import { z } from 'zod';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const contentDir = path.join(backendRoot, 'library/content');
const names = JSON.parse(readFileSync(path.join(backendRoot, 'library/amharic-names.json'), 'utf8'));

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const force = args.includes('--force');

const MODEL_IDS = (process.env.LIBRARY_MODELS || 'gemini-3.5-flash,gemini-3.5-flash-lite').split(',');
const PAUSE_MS = parseInt(process.env.LIBRARY_PAUSE_MS, 10) || 2500;
const google = createGoogle({ apiKey: process.env.CONTENT_GEMINI_API_KEY || process.env.GEMINI_API_KEY });
let modelIndex = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GEEZ = /[ሀ-᎟ⶀ-⷟꬀-꬯]/;
const OK_SYMBOLS = new Set([...'“”‘’«»–—…·•°±×÷≈≠≤≥→←↔√∞²³½¼¾€£፡።፣፤፥፦፧፨']);

/** Characters in `text` that are neither Ge'ez, ASCII, a common symbol, nor present in `english`. */
export const strayCharacters = (text, english) => {
    const allowedExtra = new Set([...english]);
    return [...new Set([...text].filter((c) => !(GEEZ.test(c) || c.charCodeAt(0) < 128 || OK_SYMBOLS.has(c) || allowedExtra.has(c) || /\s/.test(c))))];
};

// The target language is anchored with a system instruction and a worked example: without them the
// small model sometimes drifts into another script (it once wrote Sinhala for every attempt).
const SYSTEM = `You are a professional English-to-Amharic translator for Ethiopian school and university textbooks.
You always write Amharic in Ge'ez (Ethiopic) script, exactly like this example:
English: "Photosynthesis converts light energy into chemical energy stored in glucose."
Amharic: "ፎቶሲንተሲስ (Photosynthesis) የብርሃን ኃይልን በግሉኮስ ውስጥ ወደሚከማች ኬሚካላዊ ኃይል ይለውጣል።"`;

const PROMPT_RULES = `Translate the study material below from English into Amharic.
- Keep numbers, formulas, code, units and Latin-letter symbols exactly as in the English.
- For key technical terms, write the Amharic term followed by the English term in parentheses the first time it appears.
- Use clear, natural, polite Amharic. Keep Markdown formatting exactly (headings, bullets, bold).`;

/** Words in a string that contain characters from other scripts. */
const brokenWordsIn = (text, english) =>
    [...new Set(text.split(/[\s,.:;!?()[\]{}«»“”"*#_`|/\\-]+/).filter((w) => w && strayCharacters(w, english).length))];

/** Apply `fn` to every string inside a JSON-like value. */
const mapStrings = (value, fn) => {
    if (typeof value === 'string') return fn(value);
    if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn)]));
    return value;
};

/**
 * Repair words written in another script without regenerating the text: ask only for replacement
 * words (with their sentence as context) and splice them in, so nothing else can change.
 */
const patchBrokenWords = async (label, output, english) => {
    let current = output;
    for (let round = 1; round <= 3; round++) {
        const text = JSON.stringify(current);
        const broken = brokenWordsIn(text, english).slice(0, 15);
        if (!broken.length) return current;
        const contexts = broken.map((word) => {
            const i = text.indexOf(word);
            return { broken: word, context: text.slice(Math.max(0, i - 90), i + word.length + 90) };
        });
        try {
            const { output: result } = await generateText({
                model: google(MODEL_IDS[modelIndex]),
                system: SYSTEM,
                temperature: 0.1,
                maxRetries: 0,
                output: Output.object({ schema: z.object({ fixes: z.array(z.object({ broken: z.string(), fixed: z.string() })) }) }),
                prompt: `Some words in this Amharic study text were corrupted with letters from another writing system.
For each corrupted word, give the correct Amharic word written entirely in Ge'ez script that fits its context.
English source of the passage: ${english.slice(0, 3000)}
Corrupted words with context: ${JSON.stringify(contexts)}`,
            });
            await sleep(PAUSE_MS);
            for (const { broken: bad, fixed } of result.fixes || []) {
                if (!bad || !fixed || !broken.includes(bad) || strayCharacters(fixed, english).length) continue;
                current = mapStrings(current, (s) => s.split(bad).join(fixed));
            }
        } catch (error) {
            if (process.env.DEBUG_TRANSLATE) console.warn(`    ${label} patch round ${round} failed: ${error.message.slice(0, 80)}`);
            await sleep(4000);
        }
    }
    return current;
};

/**
 * Ask the model for a structured translation and validate it. Words written in another script
 * are repaired in place (patchBrokenWords); otherwise the unit is regenerated.
 */
const translateUnit = async (label, schema, payload, validate) => {
    let lastProblem = '';
    let overloadWaits = 0;
    const english = JSON.stringify(payload);
    for (let attempt = 1; attempt <= 6; attempt++) {
        const modelId = MODEL_IDS[modelIndex];
        try {
            const { output: raw } = await generateText({
                model: google(modelId),
                system: SYSTEM,
                temperature: 0.2 + 0.1 * (attempt - 1),
                maxRetries: 0,
                maxOutputTokens: 8192,
                output: Output.object({ schema }),
                prompt: `${PROMPT_RULES}\n\nReturn JSON with the same structure.\n${english}`,
            });
            await sleep(PAUSE_MS);
            let output = raw;
            let problem = validate(output);
            if (problem.startsWith('stray characters')) {
                output = await patchBrokenWords(label, output, english);
                problem = validate(output);
            }
            if (!problem) return output;
            lastProblem = problem;
            if (process.env.DEBUG_TRANSLATE) console.warn(`    ${label} attempt ${attempt}: ${problem}`);
        } catch (error) {
            const status = error?.statusCode ?? error?.lastError?.statusCode;
            lastProblem = `${status || ''} ${error.message}`.slice(0, 120);
            if ((status === 429 || status === 503 || status === 404) && modelIndex < MODEL_IDS.length - 1) {
                modelIndex += 1;
                console.warn(`    ${label}: ${modelId} unavailable (${status}); using ${MODEL_IDS[modelIndex]}`);
                attempt -= 1;
                continue;
            }
            // Temporary overload/rate limits don't count as failed attempts (up to ~10 waits)
            if ((status === 429 || status === 503) && overloadWaits < 10) {
                overloadWaits += 1;
                attempt -= 1;
                await sleep(Math.min(60000, 5000 * overloadWaits));
                continue;
            }
            await sleep(Math.min(60000, 4000 * 2 ** Math.min(attempt - 1, 4)));
        }
    }
    throw new Error(`${label}: no clean translation after 6 attempts (${lastProblem})`);
};

const checkText = (am, en) => {
    if (!am || !am.trim()) return 'empty';
    if (!GEEZ.test(am)) return 'no Ge\'ez text';
    const stray = strayCharacters(am, en);
    return stray.length ? `stray characters ${stray.join(' ')}` : '';
};

// Split Markdown notes into "## " sections so each request is small
const sections = (markdown) => markdown.split(/\n(?=## )/).map((s) => s.trim()).filter(Boolean);

const chunk = (array, size) => Array.from({ length: Math.ceil(array.length / size) }, (_, i) => array.slice(i * size, i * size + size));

async function translateTopic(item) {
    const label = item.slug;

    const { summary } = await translateUnit(`${label}/summary`, z.object({ summary: z.string() }), { summary: item.summary.en },
        (o) => checkText(o.summary, item.summary.en));

    const noteParts = [];
    for (const [i, section] of sections(item.notes.en).entries()) {
        const { markdown } = await translateUnit(`${label}/notes#${i}`, z.object({ markdown: z.string() }), { markdown: section },
            (o) => checkText(o.markdown, section) || (section.startsWith('## ') && !o.markdown.trim().startsWith('## ') ? 'lost heading' : ''));
        noteParts.push(markdown.trim());
    }

    const cards = [];
    for (const [i, group] of chunk(item.cards.en, 4).entries()) {
        const src = group.map(({ question, answer }) => ({ question, answer }));
        const { cards: out } = await translateUnit(`${label}/cards#${i}`,
            z.object({ cards: z.array(z.object({ question: z.string(), answer: z.string() })) }), { cards: src },
            (o) => o.cards.length !== src.length ? 'wrong card count'
                : o.cards.map((c, j) => checkText(c.question, src[j].question) || checkText(c.answer, src[j].answer)).find(Boolean) || '');
        out.forEach((c, j) => cards.push({ question: c.question.trim(), answer: c.answer.trim(), difficulty: group[j].difficulty }));
    }

    const quiz = [];
    for (const [i, group] of chunk(item.quiz.en, 2).entries()) {
        const src = group.map(({ question, options, explanation }) => ({ question, options, explanation }));
        const { questions: out } = await translateUnit(`${label}/quiz#${i}`,
            z.object({ questions: z.array(z.object({ question: z.string(), options: z.array(z.string()), explanation: z.string() })) }),
            { questions: src },
            (o) => {
                if (o.questions.length !== src.length) return 'wrong question count';
                for (const [j, q] of o.questions.entries()) {
                    if (q.options.length !== 4 || new Set(q.options.map((x) => x.trim())).size !== 4) return 'options must be 4 distinct';
                    const problem = checkText(q.question, src[j].question) || checkText(q.explanation, src[j].explanation)
                        || q.options.map((opt, k) => {
                            const stray = strayCharacters(opt, src[j].options[k]);
                            return stray.length ? `stray characters ${stray.join(' ')}` : '';
                        }).find(Boolean);
                    if (problem) return problem;
                }
                return '';
            });
        out.forEach((q, j) => {
            const correctIndex = group[j].options.indexOf(group[j].correctAnswer);
            const options = q.options.map((o) => o.trim());
            quiz.push({ question: q.question.trim(), options, correctAnswer: options[correctIndex], explanation: q.explanation.trim(), difficulty: group[j].difficulty });
        });
    }

    // Topic-specific preferred terms (human-reviewed), applied to every Amharic string
    const terms = Object.entries(names.terms?.[item.slug] || {});
    const unify = (text) => terms.reduce((t, [from, to]) => t.split(from).join(to), text);
    for (const c of cards) { c.question = unify(c.question); c.answer = unify(c.answer); }
    for (const q of quiz) {
        q.question = unify(q.question);
        q.options = q.options.map(unify);
        q.correctAnswer = unify(q.correctAnswer);
        q.explanation = unify(q.explanation);
    }

    return {
        title: names.titles[item.slug],
        subject: names.subjects[item.subject.en],
        summary: unify(summary.trim()),
        notes: unify(noteParts.join('\n\n')),
        cards,
        quiz,
    };
}

const files = readdirSync(contentDir).filter((f) => f.endsWith('.json')).sort();
const failures = [];
for (const file of files) {
    const filePath = path.join(contentDir, file);
    const item = JSON.parse(readFileSync(filePath, 'utf8'));
    if (only && item.slug !== only) continue;
    if (item.generated?.amharic === 'validated' && !force) {
        console.log(`• ${item.slug} — already validated, skipping`);
        continue;
    }
    if (!names.titles[item.slug] || !names.subjects[item.subject.en]) {
        console.error(`✗ ${item.slug}: missing reviewed title/subject in amharic-names.json`);
        failures.push(item.slug);
        continue;
    }
    console.log(`• ${item.slug}`);
    modelIndex = 0;
    try {
        const am = await translateTopic(item);
        item.title.am = am.title;
        item.subject.am = am.subject;
        item.summary.am = am.summary;
        item.notes.am = am.notes;
        item.cards.am = am.cards;
        item.quiz.am = am.quiz;
        item.generated = { ...item.generated, amharic: 'validated', amharicAt: new Date().toISOString() };
        writeFileSync(filePath, JSON.stringify(item, null, 2) + '\n');
        console.log(`  ✓ ${am.cards.length} cards, ${am.quiz.length} questions, ${am.notes.length} chars of notes`);
    } catch (error) {
        console.error(`  ✗ ${error.message}`);
        failures.push(item.slug);
    }
}
console.log(failures.length ? `\nFailed: ${failures.join(', ')}` : '\nAll Amharic content validated.');
process.exit(failures.length ? 1 : 0);
