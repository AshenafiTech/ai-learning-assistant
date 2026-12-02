import { gateway, generateText, streamText, Output } from 'ai';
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

/**
 * Generate multiple-choice quiz questions from document text.
 * @returns {Promise<Array<{question: string, options: string[], correctAnswer: string, explanation: string, difficulty: string}>>}
 */
export const generateQuiz = async (text, numQuestions = 5, { language = 'en' } = {}) => {
    try {
        const { output } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 8192,
            output: Output.object({
                schema: z.object({
                    questions: z.array(z.object({
                        question: z.string(),
                        options: z.array(z.string()).describe('Exactly 4 distinct answer options'),
                        correctOptionIndex: z.number().int().describe('0-based index of the correct option'),
                        explanation: z.string().describe('Brief explanation of why the answer is correct'),
                        difficulty: difficultySchema,
                    })),
                }),
            }),
            prompt: `Create exactly ${numQuestions} multiple-choice questions that test understanding of the text below.
Each question must have exactly 4 distinct options with exactly one correct answer.
Vary which option position is correct. Make wrong options plausible.
${languageRule(language)}

Text:
${clip(text, 60000)}`,
        }));

        return (output?.questions || [])
            .map(q => {
                const options = (q.options || []).map(o => String(o).trim()).filter(Boolean);
                return {
                    question: q.question?.trim(),
                    options,
                    correctAnswer: options[q.correctOptionIndex],
                    explanation: q.explanation?.trim() || '',
                    difficulty: q.difficulty || 'medium',
                };
            })
            .filter(q =>
                q.question &&
                q.options.length === 4 &&
                new Set(q.options).size === 4 &&
                q.correctAnswer
            )
            .slice(0, numQuestions);
    } catch (error) {
        throw toFriendlyError(error, 'generate the quiz');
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
