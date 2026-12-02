import { generateText, Output } from 'ai';
import { createGoogle } from '@ai-sdk/google';
import { z } from 'zod';
import { httpError } from './httpError.js';

const MODEL_ID = process.env.AI_MODEL || 'gemini-3.5-flash-lite';
const TEMPERATURE = Number(process.env.AI_TEMPERATURE) || 0.6;

// Use a Gemini API key when provided; otherwise route through Vercel AI Gateway
// (authenticated automatically on Vercel via OIDC, or with AI_GATEWAY_API_KEY).
const getModel = () => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (apiKey) return createGoogle({ apiKey })(MODEL_ID);
    return `google/${MODEL_ID}`;
};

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
export const generateFlashcards = async (text, count = 10) => {
    try {
        const { output } = await generateText({
            model: getModel(),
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

Text:
${clip(text, 60000)}`,
        });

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
export const generateQuiz = async (text, numQuestions = 5) => {
    try {
        const { output } = await generateText({
            model: getModel(),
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

Text:
${clip(text, 60000)}`,
        });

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
export const generateSummary = async (text) => {
    try {
        const { text: summary } = await generateText({
            model: getModel(),
            temperature: TEMPERATURE,
            maxOutputTokens: 2048,
            prompt: `Write a concise study summary of the text below in Markdown.
Start with a 2-3 sentence overview, then a "Key concepts" bulleted list, then "Important details" if relevant.
Keep it clear and easy to understand.

Text:
${clip(text, 80000)}`,
        });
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
export const chatWithContext = async (question, chunks, history = []) => {
    const context = chunks.map((c, i) => `[Excerpt ${i + 1}]\n${c.content}`).join('\n\n');

    try {
        const { text } = await generateText({
            model: getModel(),
            temperature: TEMPERATURE,
            maxOutputTokens: 1500,
            system: `You are a helpful study assistant answering questions about the user's document.
Base your answers on the document excerpts below. If the answer is not in the excerpts, say so clearly, then give a brief general answer if you can.
Answer in 3-8 sentences using Markdown where it helps.

Document excerpts:
${context || '(no relevant excerpts found)'}`,
            messages: [
                ...history.slice(-6).map(m => ({ role: m.role, content: m.content })),
                { role: 'user', content: question },
            ],
        });
        return text;
    } catch (error) {
        throw toFriendlyError(error, 'answer your question');
    }
};

/**
 * Explain a concept using document context.
 * @returns {Promise<string>}
 */
export const explainConcept = async (concept, context) => {
    try {
        const { text } = await generateText({
            model: getModel(),
            temperature: TEMPERATURE,
            maxOutputTokens: 1500,
            prompt: `Explain the concept "${concept}" to a student, using the context below from their study material.
Give a clear explanation in 5-9 sentences, include an example if relevant, and keep jargon minimal. Use Markdown where it helps.

Context:
${clip(context, 15000) || '(no matching context found in the document)'}`,
        });
        return text;
    } catch (error) {
        throw toFriendlyError(error, 'explain the concept');
    }
};
