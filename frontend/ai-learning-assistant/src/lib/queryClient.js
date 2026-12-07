import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
      // Retry only transient server/network failures, never 4xx
      retry: (failureCount, error) => failureCount < 2 && (!error?.status || error.status >= 500),
    },
    mutations: { retry: false },
  },
});

/** Query keys in one place so invalidation stays consistent. */
export const queryKeys = {
  profile: ["profile"],
  usage: ["usage"],
  dashboard: ["dashboard"],
  documents: ["documents"],
  document: (id) => ["documents", id],
  flashcardSets: ["flashcard-sets"],
  flashcardsForDocument: (id) => ["flashcard-sets", "document", id],
  quizzes: ["quizzes"],
  quizzesForDocument: (id) => ["quizzes", "document", id],
  quiz: (id) => ["quizzes", id],
  quizAttempts: (id) => ["quizzes", id, "attempts"],
  // Outside "quizzes" so refreshing quiz lists never refetches an attempt being taken
  quizAttempt: (attemptId) => ["quiz-attempt", attemptId],
  chatHistory: (id) => ["chat", id],
  summary: (id) => ["summary", id],
  studyGuide: (id) => ["studyGuide", id],
  mindMap: (id) => ["mindMap", id],
  audioOverview: (id) => ["audioOverview", id],
  library: (params) => ["library", params],
  reviewStats: ["review", "stats"],
  reviewQueue: (deckId) => ["review", "queue", deckId || "all"],
  libraryTopic: (slug, lang) => ["library", "topic", slug, lang],
  prepTracks: ["prep", "list"],
  adminReports: (filters) => (filters ? ["admin", "reports", filters] : ["admin", "reports"]),
  prepTrack: (track) => ["prep", "track", track],
};
