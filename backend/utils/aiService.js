import { generateText, Output } from 'ai';
import { createGoogle } from '@ai-sdk/google';
import { z } from 'zod';
import { httpError } from './httpError.js';

const TEMPERATURE = Number(process.env.AI_TEMPERATURE) || 0.6;

// Primary model plus fallbacks. On the free tier each model has its own daily quota, so when one is
// exhausted (429) or overloaded (503) requests move to the next model instead of failing.
const modelIds = () => [
    process.env.AI_MODEL || 'gemini-2.5-flash-lite',
    ...(process.env.AI_MODEL_FALLBACKS ?? 'gemini-3.1-flash-lite,gemini-3.5-flash-lite')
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
    return modelIds().map((id) => ({ id, model: google ? google(id) : `google/${id}` }));
};

const statusOf = (error) => error?.statusCode ?? error?.status ?? error?.lastError?.statusCode;

/**
 * Run `call(model)` with the first available model, falling back on quota/overload errors.
 * A model that ran out of daily quota is skipped for 15 minutes; an overloaded one for 1 minute.
 */
const withModelFallback = async (call) => {
    const candidates = candidateModels();
    const now = Date.now();
    const available = candidates.filter(({ id }) => (cooldownUntil.get(id) || 0) <= now);
    let lastError;
    for (const { id, model } of available.length ? available : candidates) {
        try {
            return await call(model);
        } catch (error) {
            lastError = error;
            const status = statusOf(error);
            if (status === 429 || status === 503 || status === 404) {
                cooldownUntil.set(id, Date.now() + (status === 503 ? 60 : 15 * 60) * 1000);
                console.warn(`AI model ${id} unavailable (${status}); trying the next model`);
                continue;
            }
            throw error;
        }
    }
    throw lastError;
};

const LANGUAGE_NAMES = { en: 'English', am: 'Amharic (አማርኛ, Ge\'ez script)' };

// Instruction appended to prompts so study material is written in the user's language
const languageRule = (language = 'en') =>
    `Write all of your output in ${LANGUAGE_NAMES[language] || LANGUAGE_NAMES.en}` +
    (language === 'am' ? ', keeping technical terms in English in parentheses where helpful.' : '.');

// Gemini Flash Lite has a very large context window; cap input to keep latency and cost low.
const clip = (text = '', max) => (text.length > max ? text.slice(0, max) : text);

const toFriendlyError = (error, action) => {
    console.error(`AI error while ${action}:`, error);
    const status = error?.statusCode ?? error?.status ?? error?.lastError?.statusCode;
    if (status === 429) {
        return httpError(429, 'The AI service is busy (rate limit reached). Please wait a minute and try again.');
    }
    if (status === 401 || status === 403) {
        return httpError(502, 'The AI service rejected our credentials. Please contact the site owner.');
    }
    return httpError(502, `Failed to ${action}. Please try again.`);
};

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

/**
 * Answer a question using relevant document chunks and recent conversation.
 * @param {string} question
 * @param {Array<{content: string}>} chunks
 * @param {Array<{role: 'user'|'assistant', content: string}>} history
 * @returns {Promise<string>}
 */
export const chatWithContext = async (question, chunks, history = [], { language = 'en' } = {}) => {
    const context = chunks.map((c, i) => `[Excerpt ${i + 1}]\n${c.content}`).join('\n\n');

    try {
        const { text } = await withModelFallback((model) => generateText({
            model,
            temperature: TEMPERATURE,
            maxOutputTokens: 1500,
            system: `You are a helpful study assistant answering questions about the user's document.
Base your answers on the document excerpts below. If the answer is not in the excerpts, say so clearly, then give a brief general answer if you can.
Answer in 3-8 sentences using Markdown where it helps.
${languageRule(language)}

Document excerpts:
${context || '(no relevant excerpts found)'}`,
            messages: [
                ...history.slice(-6).map(m => ({ role: m.role, content: m.content })),
                { role: 'user', content: question },
            ],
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
