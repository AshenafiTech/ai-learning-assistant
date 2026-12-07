import { gateway, generateSpeech, generateText, streamText, Output } from 'ai';
import { createGoogle } from '@ai-sdk/google';
import { z } from 'zod';
import { httpError } from './httpError.js';

const TEMPERATURE = Number(process.env.AI_TEMPERATURE) || 0.6;

// Primary model plus fallbacks. On the free tier each model has its own daily quota (per project:
// 3.5 Flash Lite ~500 requests, 2.5 Flash Lite only 20), so the largest quotas come first, and when one
// is exhausted (429) or overloaded (503) requests move to the next model instead of failing.
const modelIds = () => [
    process.env.AI_MODEL || 'gemini-3.5-flash-lite',
    ...(process.env.AI_MODEL_FALLBACKS ?? 'gemini-3.1-flash-lite,gemini-2.5-flash-lite,gemini-3.5-flash')
        .split(',').map((id) => id.trim()).filter(Boolean),
].filter((id, i, all) => all.indexOf(id) === i);

let modelOverride = null;

/** Tests: replace the model(s), e.g. a MockLanguageModelV4 or an array to exercise fallback. */
export const setModelForTesting = (model) => {
    modelOverride = model;
    cooldownUntil.clear();
};

const cooldownUntil = new Map(); // model id -> time before which we skip it

const candidateModels = () => {
    if (modelOverride) {
        return [].concat(modelOverride).map((model, i) => ({ id: `test-${i}`, model }));
    }
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const google = apiKey ? createGoogle({ apiKey }) : null;
    return modelIds().map((id) => ({ id, model: google ? google(id) : gateway(`google/${id}`) }));
};

const statusOf = (error) => error?.statusCode ?? error?.status ?? error?.lastError?.statusCode;

/**
 * A language model that tries each candidate in turn. A model that ran out of its daily quota is
 * skipped for 30 minutes, one that hangs for 5, and one that is rate limited per minute, overloaded
 * (503) or missing (404) for 1. Because the switch happens inside the model call, it works for
 * streaming too (before any text is sent).
 */
// How long a model may take to start answering before we try the next one. Streams start within a few
// seconds when a model is healthy; full (structured) generations can legitimately take longer.
const attemptTimeoutMs = (method) => (method === 'doStream'
    ? Number(process.env.AI_STREAM_START_TIMEOUT_MS) || 20000
    : Number(process.env.AI_GENERATE_TIMEOUT_MS) || 60000);

// A 429 is either the per-minute limit (passes quickly) or the daily quota (lasts until it resets)
const isDailyQuota = (error) =>
    /PerDay/i.test(String(error?.responseBody ?? error?.lastError?.responseBody ?? error?.message ?? ''));

class ModelTimeoutError extends Error {
    constructor(id, ms) {
        super(`AI model ${id} did not respond within ${ms / 1000}s`);
        this.name = 'ModelTimeoutError';
    }
}

/** Call one model, abandoning it if it doesn't respond in time (the caller's abort still applies). */
const attempt = async (id, model, method, options) => {
    const controller = new AbortController();
    const outer = options.abortSignal;
    if (outer?.aborted) controller.abort(outer.reason);
    // Stays attached: for streams the signal keeps governing the body after the call returns
    outer?.addEventListener('abort', () => controller.abort(outer.reason), { once: true });

    const ms = attemptTimeoutMs(method);
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const error = new ModelTimeoutError(id, ms);
            controller.abort(error);
            reject(error);
        }, ms);
    });
    try {
        return await Promise.race([model[method]({ ...options, abortSignal: controller.signal }), timeout]);
    } finally {
        clearTimeout(timer);
    }
};

const fallbackModel = () => {
    const candidates = candidateModels();
    const run = async (method, options) => {
        const now = Date.now();
        const available = candidates.filter(({ id }) => (cooldownUntil.get(id) || 0) <= now);
        let lastError;
        for (const { id, model } of available.length ? available : candidates) {
            try {
                return await attempt(id, model, method, options);
            } catch (error) {
                lastError = error;
                if (options.abortSignal?.aborted) throw error; // the student stopped: don't try others
                const status = statusOf(error);
                const timedOut = error instanceof ModelTimeoutError;
                if (timedOut || status === 429 || status === 503 || status === 404) {
                    const minutes = timedOut ? 5 : status === 429 && isDailyQuota(error) ? 30 : 1;
                    cooldownUntil.set(id, Date.now() + minutes * 60 * 1000);
                    console.warn(`AI model ${id} unavailable (${timedOut ? 'timeout' : status}); trying the next model`);
                    continue;
                }
                throw error;
            }
        }
        throw lastError;
    };
    return {
        specificationVersion: 'v4',
        provider: 'gobez.fallback',
        modelId: candidates.map(({ id }) => id).join(','),
        supportedUrls: {},
        doGenerate: (options) => run('doGenerate', options),
        doStream: (options) => run('doStream', options),
    };
};

/** Run `call(model)` with the fallback model. */
const withModelFallback = (call) => call(fallbackModel());

const LANGUAGE_NAMES = { en: 'English', am: 'Amharic (አማርኛ, Ge\'ez script)' };

// Instruction appended to prompts so study material is written in the user's language
const languageRule = (language = 'en') =>
    `Write all of your output in ${LANGUAGE_NAMES[language] || LANGUAGE_NAMES.en}` +
    (language === 'am' ? ', keeping technical terms in English in parentheses where helpful.' : '.');

// Gemini Flash Lite has a very large context window; cap input to keep latency and cost low.
const clip = (text = '', max) => (text.length > max ? text.slice(0, max) : text);

const toFriendlyError = (error, action) => {
    console.error(`AI error while ${action}:`, error);
    const status = statusOf(error);
    if (status === 429) {
        return httpError(429, 'The AI service is busy (rate limit reached). Please wait a minute and try again.');
    }
    if (status === 401 || status === 403) {
        return httpError(502, 'The AI service rejected our credentials. Please contact the site owner.');
    }
    return httpError(502, `Failed to ${action}. Please try again.`);
};

/** A user-facing message for an AI error (used inside streams, where status codes can't change). */
export const friendlyAiMessage = (error, action = 'answer your question') => toFriendlyError(error, action).message;

const difficultySchema = z.enum(['easy', 'medium', 'hard']).catch('medium');

/**
 * Generate flashcards from document text.
 * @returns {Promise<Array<{question: string, answer: string, difficulty: string}>>}
 */
export const generateFlashcards = async (text, count = 10, { language = 'en' } = {}) => {
    try {
        const { output } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 8192,
            output: Output.object({
                schema: z.object({
                    flashcards: z.array(z.object({
                        question: z.string().describe('A clear, specific question'),
                        answer: z.string().describe('A concise, accurate answer'),
                        difficulty: difficultySchema,
                    })),
                }),
            }),
            prompt: `Create exactly ${count} educational flashcards that help a student study the text below.
Cover the most important concepts, definitions and facts, spread across the whole text.
Each answer should be 1-3 sentences. Rate difficulty as easy, medium or hard.
${languageRule(language)}

Text:
${clip(text, 60000)}`,
        }));

        return (output?.flashcards || [])
            .map(card => ({
                question: card.question?.trim(),
                answer: card.answer?.trim(),
                difficulty: card.difficulty || 'medium',
            }))
            .filter(card => card.question && card.answer)
            .slice(0, count);
    } catch (error) {
        throw toFriendlyError(error, 'generate flashcards');
    }
};

export const TRUE_FALSE_LABELS = { en: ['True', 'False'], am: ['እውነት', 'ሐሰት'] };

const QUESTION_TYPE_RULES = {
    mcq: 'multiple choice ("mcq"): exactly 4 distinct, plausible options with exactly one correct; vary its position',
    truefalse: 'true/false ("truefalse"): a clear statement that is definitely true or definitely false per the text; set isTrue',
    short: 'short answer ("short"): answerable in 1-3 sentences; put a model answer in "answer"',
};

const DIFFICULTY_RULES = {
    easy: 'All questions easy: recall of key facts and definitions.',
    medium: 'All questions medium: understanding and applying ideas, not just recall.',
    hard: 'All questions hard: analysis, comparison, multi-step reasoning or applying ideas to new cases.',
    mixed: 'Mix difficulties: some easy, mostly medium, a few hard.',
};

/**
 * Generate quiz questions from document text.
 * @param {string} text - document text; PDFs carry "[Page N]" markers
 * @param {object} options
 * @param {number} options.count
 * @param {Array<'mcq'|'truefalse'|'short'>} [options.types]
 * @param {'mixed'|'easy'|'medium'|'hard'} [options.difficulty]
 * @param {string} [options.topic] - only ask about this
 * @param {string[]} [options.weakSpots] - questions/cards the student got wrong: target these ideas
 * @returns {Promise<Array<{type, question, options, correctAnswer, explanation, difficulty, page}>>}
 */
export const generateQuiz = async (text, {
    count = 5, types = ['mcq'], difficulty = 'mixed', topic = '', weakSpots = [], language = 'en',
} = {}) => {
    const allowed = types.filter((t) => QUESTION_TYPE_RULES[t]);
    const useTypes = allowed.length ? allowed : ['mcq'];
    const paged = /\[Page \d+\]/.test(text);
    try {
        const { output } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 8192,
            output: Output.object({
                schema: z.object({
                    questions: z.array(z.object({
                        type: z.enum(['mcq', 'truefalse', 'short']).catch(useTypes[0]),
                        question: z.string(),
                        options: z.array(z.string()).optional().describe('mcq only: exactly 4 options'),
                        correctOptionIndex: z.number().int().optional().describe('mcq only: 0-based index of the correct option'),
                        isTrue: z.boolean().optional().describe('truefalse only'),
                        answer: z.string().optional().describe('short only: a model answer'),
                        explanation: z.string().describe('Brief explanation of the correct answer'),
                        difficulty: difficultySchema,
                        page: z.number().int().nullable().optional().describe('Page the question is based on'),
                    })),
                }),
            }),
            prompt: `Create exactly ${count} quiz questions that test understanding of the study material below.
Question types to use${useTypes.length > 1 ? ' (mix them roughly evenly)' : ''}:
${useTypes.map((t) => `- ${QUESTION_TYPE_RULES[t]}`).join('\n')}
${DIFFICULTY_RULES[difficulty] || DIFFICULTY_RULES.mixed}
${topic ? `Only ask about this topic: ${topic}\n` : ''}${weakSpots.length ? `The student recently got these wrong. Target the same ideas from new angles (don't repeat them word for word):\n${weakSpots.map((w) => `- ${w}`).join('\n')}\n` : ''}Every question must be answerable from the material. Keep questions independent of each other.
${paged ? 'The material is marked with [Page N]; set "page" to the page each question is based on.' : 'Set "page" to null.'}
${languageRule(language)}

Material:
${clip(text, 60000)}`,
        }));

        const [trueLabel, falseLabel] = TRUE_FALSE_LABELS[language] || TRUE_FALSE_LABELS.en;
        return (output?.questions || [])
            .map((q) => {
                const base = {
                    type: q.type,
                    question: q.question?.trim(),
                    explanation: q.explanation?.trim() || '',
                    difficulty: q.difficulty || 'medium',
                    page: paged && Number.isInteger(q.page) && q.page > 0 ? q.page : null,
                };
                if (q.type === 'truefalse' && typeof q.isTrue === 'boolean') {
                    return { ...base, options: [trueLabel, falseLabel], correctAnswer: q.isTrue ? trueLabel : falseLabel };
                }
                if (q.type === 'short') {
                    return { ...base, options: [], correctAnswer: q.answer?.trim() || '' };
                }
                const options = (q.options || []).map((o) => String(o).trim()).filter(Boolean);
                return { ...base, type: 'mcq', options, correctAnswer: options[q.correctOptionIndex] };
            })
            .filter((q) =>
                q.question &&
                q.correctAnswer &&
                useTypes.includes(q.type) &&
                (q.type !== 'mcq' || (q.options.length === 4 && new Set(q.options).size === 4)))
            .slice(0, count);
    } catch (error) {
        throw toFriendlyError(error, 'generate the quiz');
    }
};

/**
 * Grade short answers against model answers in one call.
 * @param {Array<{question: string, reference: string, response: string}>} items
 * @returns {Promise<Array<{grade: 'correct'|'partial'|'incorrect', feedback: string}>>} in input order
 */
export const gradeShortAnswers = async (items, { language = 'en' } = {}) => {
    try {
        const { output } = await withModelFallback((model) => generateText({
            model,
            temperature: 0.2,
            maxOutputTokens: 4096,
            output: Output.object({
                schema: z.object({
                    grades: z.array(z.object({
                        index: z.number().int(),
                        grade: z.enum(['correct', 'partial', 'incorrect']).catch('incorrect'),
                        feedback: z.string(),
                    })),
                }),
            }),
            prompt: `Grade a student's short answers. Compare each answer with the model answer.
- "correct": the key idea is right (different wording, spelling mistakes or extra detail are fine)
- "partial": partly right, or right but missing an important part
- "incorrect": wrong, irrelevant or empty
Feedback: 1-2 encouraging sentences saying what was right and what was missing. Address the student as "you".
Answers may be in English or Amharic; judge the meaning, not the language. ${languageRule(language)}

${items.map((item, i) => `#${i}
Question: ${item.question}
Model answer: ${item.reference}
Student answer: ${item.response}`).join('\n\n')}`,
        }));
        const byIndex = new Map((output?.grades || []).map((g) => [g.index, g]));
        return items.map((_, i) => {
            const g = byIndex.get(i);
            return g ? { grade: g.grade, feedback: g.feedback?.trim() || '' } : null;
        });
    } catch (error) {
        throw toFriendlyError(error, 'grade your answers');
    }
};

/**
 * Explain why a quiz answer was wrong, citing numbered sources from the document.
 * @returns {Promise<string>} Markdown with [S1] citations
 */
export const explainMistake = async ({ question, correctAnswer, response, explanation, sources, title, language = 'en' }) => {
    const sourceBlocks = sources
        .map((s) => `<source id="${s.id}"${s.page ? ` page="${s.page}"` : ''}>\n${s.content}\n</source>`)
        .join('\n');
    try {
        const { text } = await withModelFallback((model) => generateText({
            model,
            temperature: 0.4,
            maxOutputTokens: 900,
            prompt: `A student studying "${title}" answered a quiz question. Help them understand their mistake, kindly and briefly (3-6 sentences).
Explain what the correct answer means and why, and${response ? ' what is wrong or missing in their answer' : ' that they left it blank'}. Use the sources; end each sentence that uses one with its id, e.g. [S2]. Use only the ids below.
${languageRule(language)}

Question: ${question}
Correct answer: ${correctAnswer}
Student's answer: ${response || '(no answer)'}
${explanation ? `Quiz explanation: ${explanation}\n` : ''}
<sources>
${sourceBlocks || '(no matching text found in the document)'}
</sources>`,
        }));
        return text.trim();
    } catch (error) {
        throw toFriendlyError(error, 'explain this answer');
    }
};

/**
 * Summarize document text (Markdown).
 * @returns {Promise<string>}
 */
export const generateSummary = async (text, { language = 'en' } = {}) => {
    try {
        const { text: summary } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 2048,
            prompt: `Write a concise study summary of the text below in Markdown.
Start with a 2-3 sentence overview, then a "Key concepts" bulleted list, then "Important details" if relevant.
Keep it clear and easy to understand.
${languageRule(language)}

Text:
${clip(text, 80000)}`,
        }));
        return summary;
    } catch (error) {
        throw toFriendlyError(error, 'generate the summary');
    }
};

const pageSchema = z.number().int().nullable().catch(null).describe('The [Page N] this comes from, or null');
const PAGE_RULE = 'The text may have [Page N] markers. Set "page" to the page each item comes from, or null when the text has no page markers.';

const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
/** A page the document actually has, else null (models sometimes invent pages). */
const validPage = (page, pages) => (Number.isInteger(page) && page >= 1 && page <= pages ? page : null);

/**
 * A study guide for exam preparation: overview, key terms, main ideas and likely exam questions,
 * each tied to its page when the text has [Page N] markers.
 * @param {string} text Study text (see studyText)
 * @param {{language?: string, pages?: number}} options pages: how many pages the document has
 */
export const generateStudyGuide = async (text, { language = 'en', pages = 0 } = {}) => {
    try {
        const { output } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 8192,
            output: Output.object({
                schema: z.object({
                    overview: z.string().describe('2-3 sentences on what the material covers'),
                    keyTerms: z.array(z.object({ term: z.string(), definition: z.string(), page: pageSchema })),
                    mainIdeas: z.array(z.object({ title: z.string(), points: z.array(z.string()), page: pageSchema })),
                    examQuestions: z.array(z.object({ question: z.string(), answer: z.string(), page: pageSchema })),
                }),
            }),
            prompt: `Write a study guide that helps a student prepare for an exam on the text below.
- overview: 2-3 sentences on what the material covers.
- keyTerms: 6-12 of the most important terms, each with a one-sentence definition taken from the text.
- mainIdeas: 3-7 main ideas, each with a short title and 2-4 short bullet points.
- examQuestions: 5-8 questions likely to come up in an exam on this material, each with a model answer of 1-3 sentences.
Use only what the text says. ${PAGE_RULE}
${languageRule(language)}

Text:
${clip(text, 80000)}`,
        }));

        const guide = {
            overview: cleanText(output?.overview, 1200),
            keyTerms: (output?.keyTerms || [])
                .map((k) => ({ term: cleanText(k.term, 120), definition: cleanText(k.definition, 600), page: validPage(k.page, pages) }))
                .filter((k) => k.term && k.definition)
                .slice(0, 15),
            mainIdeas: (output?.mainIdeas || [])
                .map((m) => ({
                    title: cleanText(m.title, 160),
                    points: (m.points || []).map((p) => cleanText(p, 400)).filter(Boolean).slice(0, 6),
                    page: validPage(m.page, pages),
                }))
                .filter((m) => m.title && m.points.length)
                .slice(0, 8),
            examQuestions: (output?.examQuestions || [])
                .map((q) => ({ question: cleanText(q.question, 400), answer: cleanText(q.answer, 800), page: validPage(q.page, pages) }))
                .filter((q) => q.question && q.answer)
                .slice(0, 10),
        };
        if (!guide.keyTerms.length && !guide.mainIdeas.length) throw new Error('Empty study guide');
        return guide;
    } catch (error) {
        throw toFriendlyError(error, 'generate the study guide');
    }
};

/**
 * A mind map of the main concepts: a central topic with branches (themes), their sub-topics and
 * short details. Labels are short phrases, not sentences.
 * @returns {Promise<{central: string, branches: Array<{label: string, page: number|null, children: Array<{label: string, details: string[]}>}>}>}
 */
export const generateMindMap = async (text, { language = 'en', pages = 0 } = {}) => {
    try {
        const { output } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 4096,
            output: Output.object({
                schema: z.object({
                    central: z.string().describe('The central topic, 2-5 words'),
                    branches: z.array(z.object({
                        label: z.string(),
                        page: pageSchema,
                        children: z.array(z.object({ label: z.string(), details: z.array(z.string()) })),
                    })),
                }),
            }),
            prompt: `Make a mind map of the main concepts in the text below.
- central: the central topic in 2-5 words.
- branches: 4-7 main themes. Each has 2-5 children (sub-topics), and each child has 0-3 short details.
Every label and detail is a short phrase of at most 8 words, not a sentence. Order branches as the text covers them.
${PAGE_RULE}
${languageRule(language)}

Text:
${clip(text, 80000)}`,
        }));

        const map = {
            central: cleanText(output?.central, 80),
            branches: (output?.branches || [])
                .map((b) => ({
                    label: cleanText(b.label, 80),
                    page: validPage(b.page, pages),
                    children: (b.children || [])
                        .map((c) => ({
                            label: cleanText(c.label, 80),
                            details: (c.details || []).map((d) => cleanText(d, 100)).filter(Boolean).slice(0, 4),
                        }))
                        .filter((c) => c.label)
                        .slice(0, 6),
                }))
                .filter((b) => b.label)
                .slice(0, 8),
        };
        if (!map.central || map.branches.length < 2) throw new Error('Empty mind map');
        return map;
    } catch (error) {
        throw toFriendlyError(error, 'make the mind map');
    }
};

// Audio overviews: a short spoken script read aloud by a Gemini speech model
let speechModelForTesting = null;
export const setSpeechModelForTesting = (model) => {
    speechModelForTesting = model;
};

/**
 * Audio overviews are off unless AUDIO_OVERVIEWS=on, and need a Gemini API key (speech goes to
 * Google directly, not through the gateway).
 */
export const audioEnabled = () =>
    process.env.AUDIO_OVERVIEWS === 'on' && Boolean(speechModelForTesting || process.env.GEMINI_API_KEY);

const speechModel = () =>
    speechModelForTesting ||
    createGoogle({ apiKey: process.env.GEMINI_API_KEY }).speech(process.env.AUDIO_MODEL || 'gemini-3.8-flash-lite-tts');

/** The script of a ~2 minute spoken overview of the text, written to be read aloud. */
export const generateAudioScript = async (text, { language = 'en' } = {}) => {
    try {
        const { text: script } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 2048,
            prompt: `Write the script of a short spoken audio overview of the text below, for a student to listen to while revising.
- About 2 minutes long: 250-320 words.
- Start with what the material is about, explain its 3-5 most important ideas in a natural order, and end with a one-sentence recap.
- It will be read aloud by a single voice: write plain, friendly spoken sentences. No Markdown, headings, lists, symbols, page numbers or citations. Say abbreviations in full the first time.
- Use only what the text says.
${languageRule(language)}

Text:
${clip(text, 60000)}`,
        }));
        const clean = (script || '').replace(/[*#_`>]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 4000);
        if (clean.split(/\s+/).length < 40) throw new Error('Audio script too short');
        return clean;
    } catch (error) {
        throw toFriendlyError(error, 'write the audio overview');
    }
};

const SPEECH_TIMEOUT_MS = 150_000;

/**
 * Read a script aloud. Gemini speech models return a WAV file.
 * @returns {Promise<{bytes: Uint8Array, mediaType: string}>}
 */
export const speak = async (script) => {
    try {
        const { audio } = await generateSpeech({
            model: speechModel(),
            text: script,
            voice: process.env.AUDIO_VOICE || 'Kore',
            outputFormat: 'wav',
            abortSignal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
        });
        const bytes = audio?.uint8Array;
        if (!bytes?.length) throw new Error('No audio returned');
        // Trust the file's own header over the SDK's guess
        const isWav = Buffer.from(bytes.subarray(0, 4)).toString('latin1') === 'RIFF';
        return { bytes, mediaType: isWav ? 'audio/wav' : audio.mediaType || 'audio/wav' };
    } catch (error) {
        throw toFriendlyError(error, 'record the audio overview');
    }
};

const MAX_CHAT_HISTORY = 6;

const GENERAL_KNOWLEDGE = { en: '(general knowledge)', am: '(አጠቃላይ እውቀት)' };

/** System prompt for document chat: numbered sources the answer must cite. */
const chatSystemPrompt = ({ title, sources, language }) => {
    const sourceBlocks = sources
        .map((s) => `<source id="${s.id}"${s.page ? ` page="${s.page}"` : ''}>\n${s.content}\n</source>`)
        .join('\n');
    return `You are Gobez, a friendly study assistant. A student is studying "${title}". Answer their questions using these numbered sources from their material:

<sources>
${sourceBlocks || '(the document has no readable text)'}
</sources>

How to answer:
1. Use the sources above. End every sentence that uses them with the id of the source it came from in square brackets, e.g. [S2], or [S1][S3] for more than one. Use only the ids above.
2. Answer from the sources whenever they cover the question, even partly or indirectly. Only if they don't cover it at all, say so in one sentence, then give a brief general answer that ends with "${GENERAL_KNOWLEDGE[language] || GENERAL_KNOWLEDGE.en}" and has no source ids.
3. Be clear and concise: usually 2-8 sentences, or a short list. Use Markdown (bold key terms, lists, a table for comparisons). No headings for short answers.
4. ${languageRule(language)} Keep the ids exactly as written (S1, S2, ...).

Example of the citation style:
"Plants make glucose during the **light-independent reactions** [S3]. These reactions use the ATP made in the light reactions [S2][S3]."`;
};

const chatMessages = (question, history) => [
    ...history.slice(-MAX_CHAT_HISTORY).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: question },
];

/**
 * Stream an answer to a question about a document, citing numbered sources.
 * @param {{question: string, sources: Array<{id: string, page: number|null, content: string}>,
 *   history?: Array<{role: 'user'|'assistant', content: string}>, title: string, language?: string,
 *   abortSignal?: AbortSignal}} options
 */
export const streamChat = ({ question, sources, history = [], title, language = 'en', abortSignal }) =>
    streamText({
        model: fallbackModel(),
        temperature: TEMPERATURE,
        maxOutputTokens: 1500,
        maxRetries: 1,
        system: chatSystemPrompt({ title, sources, language }),
        messages: chatMessages(question, history),
        abortSignal,
    });

/**
 * Answer a question about a document (non-streaming), citing numbered sources.
 * @returns {Promise<string>}
 */
export const chatWithContext = async ({ question, sources, history = [], title, language = 'en' }) => {
    try {
        const { text } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 1500,
            maxRetries: 1,
            system: chatSystemPrompt({ title, sources, language }),
            messages: chatMessages(question, history),
        }));
        return text;
    } catch (error) {
        throw toFriendlyError(error, 'answer your question');
    }
};

/**
 * Explain a concept using document context.
 * @returns {Promise<string>}
 */
export const explainConcept = async (concept, context, { language = 'en' } = {}) => {
    try {
        const { text } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 1500,
            prompt: `Explain the concept "${concept}" to a student, using the context below from their study material.
Give a clear explanation in 5-9 sentences, include an example if relevant, and keep jargon minimal. Use Markdown where it helps.
${languageRule(language)}

Context:
${clip(context, 15000) || '(no matching context found in the document)'}`,
        }));
        return text;
    } catch (error) {
        throw toFriendlyError(error, 'explain the concept');
    }
};
