const envBase = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const defaultBase = typeof window !== "undefined" && window.location.origin
  ? window.location.origin
  : "http://localhost:5000";

export const BASE_URL = envBase || defaultBase;

export const API_PATHS = {
  AUTH: {
    REGISTER: "/api/auth/register",
    LOGIN: "/api/auth/login",
    LOGOUT: "/api/auth/logout",
    GET_PROFILE: "/api/auth/profile",
    UPDATE_PROFILE: "/api/auth/profile",
    CHANGE_PASSWORD: "/api/auth/change-password",
    DELETE_ACCOUNT: "/api/auth/account",
  },

  DOCUMENTS: {
    // Step 1: browser -> Vercel Blob (token issued here); Step 2: register the blob URL
    UPLOAD_TOKEN: "/api/documents/upload-token",
    CREATE: "/api/documents",
    GET_DOCUMENTS: "/api/documents",
    GET_DOCUMENT_BY_ID: (id) => `/api/documents/${id}`,
    UPDATE_DOCUMENT: (id) => `/api/documents/${id}`,
    DELETE_DOCUMENT: (id) => `/api/documents/${id}`,
  },

  AI: {
    GENEREATE_FLASHCARDS: "/api/ai/generate-flashcards",
    GENERATE_QUIZ: "/api/ai/generate-quiz",
    GENERATE_SUMMARY: "/api/ai/generate-summary",
    CHAT: "/api/ai/chat",
    EXPLAIN_CONCEPT: "/api/ai/explain-concept",
    CHAT_STREAM: "/api/ai/chat/stream",
    GET_CHAT_HISTORY: (documentId) => `/api/ai/chat-history/${documentId}`,
    CLEAR_CHAT_HISTORY: (documentId) => `/api/ai/chat-history/${documentId}`,
    GET_SUMMARY: (documentId) => `/api/ai/summary/${documentId}`,
    GENERATE_STUDY_GUIDE: "/api/ai/generate-study-guide",
    GET_STUDY_GUIDE: (documentId) => `/api/ai/study-guide/${documentId}`,
    GENERATE_MIND_MAP: "/api/ai/generate-mind-map",
    GET_MIND_MAP: (documentId) => `/api/ai/mind-map/${documentId}`,
    GENERATE_AUDIO: "/api/ai/generate-audio",
    GET_AUDIO: (documentId) => `/api/ai/audio/${documentId}`,
  },

  FLASHCARDS: {
    GET_ALL_FLASHCARD_SETS: "/api/flashcards",
    GET_FLASHCARDS_FOR_DOC: (documentId) => `/api/flashcards/${documentId}`,
    REVIEW_FLASHCARDS: (cardId) => `/api/flashcards/${cardId}/review`,
    TOGGLE_STAR: (cardId) => `/api/flashcards/${cardId}/star`,
    DELETE_FLASHCARD_SET: (setId) => `/api/flashcards/${setId}`,
  },

  QUIZZES: {
    GET_ALL_QUIZZES: "/api/quizzes",
    GET_QUIZZES_FOR_DOC: (documentId) => `/api/quizzes/${documentId}`,
    // Backend route is GET /api/quizzes/quiz/:id
    GET_QUIZ_BY_ID: (quizId) => `/api/quizzes/quiz/${quizId}`,
    DELETE_QUIZ: (quizId) => `/api/quizzes/${quizId}`,
    // Attempts: POST starts (or resumes), GET lists completed ones
    ATTEMPTS: (quizId) => `/api/quizzes/${quizId}/attempts`,
    ATTEMPT: (attemptId) => `/api/quizzes/attempts/${attemptId}`,
    ANSWER: (attemptId, questionIndex) => `/api/quizzes/attempts/${attemptId}/answers/${questionIndex}`,
    EXPLAIN: (attemptId, questionIndex) => `/api/quizzes/attempts/${attemptId}/answers/${questionIndex}/explain`,
    SUBMIT_ATTEMPT: (attemptId) => `/api/quizzes/attempts/${attemptId}/submit`,
    CARDS_FROM_MISTAKES: (attemptId) => `/api/quizzes/attempts/${attemptId}/cards`,
  },

  PROGRESS: {
    GET_DASHBOARD: "/api/progress/dashboard",
  },

  USAGE: "/api/usage",
};
