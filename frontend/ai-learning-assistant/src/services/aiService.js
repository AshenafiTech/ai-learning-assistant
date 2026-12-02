import { api } from "../lib/api";
import { API_PATHS } from "../utils/apiPaths";

// { success, data: flashcardSet }
const generateFlashcards = (documentId, options) =>
    api.post(API_PATHS.AI.GENEREATE_FLASHCARDS, { documentId, ...options });

// { success, data: quiz }
const generateQuiz = (documentId, options) =>
    api.post(API_PATHS.AI.GENERATE_QUIZ, { documentId, ...options });

// { success, data: { summary } }
const generateSummary = (documentId) => api.post(API_PATHS.AI.GENERATE_SUMMARY, { documentId });

// { question, answer, relevantChunks, chatHistoryId }
const chat = (documentId, message) =>
    api.post(API_PATHS.AI.CHAT, { documentId, question: message }).then((body) => body?.data || body);

// { success, data: { explanation } }
const explainConcept = (documentId, concept) => api.post(API_PATHS.AI.EXPLAIN_CONCEPT, { documentId, concept });

// [{ id, role, content, timestamp, sources: [{ id, page, chunkIndex, quote }] }]
const getChatHistory = (documentId) =>
    api.get(API_PATHS.AI.GET_CHAT_HISTORY(documentId)).then((body) => body?.data || body);

const clearChatHistory = (documentId) => api.delete(API_PATHS.AI.CLEAR_CHAT_HISTORY(documentId));

// { summary, language, updatedAt } | null
const getSavedSummary = (documentId) =>
    api.get(API_PATHS.AI.GET_SUMMARY(documentId)).then((body) => body?.data ?? null);

const aiService = {
    generateFlashcards,
    generateQuiz,
    generateSummary,
    chat,
    sendMessage: chat, // alias used by the chat UI
    explainConcept,
    getChatHistory,
    clearChatHistory,
    getSavedSummary,
};

export default aiService;
