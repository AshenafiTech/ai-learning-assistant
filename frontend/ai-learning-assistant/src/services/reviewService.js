import { api } from "../lib/api";

// Spaced-repetition review (FSRS). Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy.

/** { cards: [{ id, deckId, documentId, documentTitle, question, answer, state, intervals: {1..4: ms} }], counts: { due, new, newRemainingAfterToday }, nextDueAt } */
const getQueue = ({ deckId } = {}) =>
  api.get("/api/review/queue", { params: deckId ? { deckId } : {} }).then((body) => body?.data);

/** Resolves to { reviewId, card: { id, state, dueAt, scheduledDays }, replayed } */
const rate = (cardId, { rating, durationMs, clientId }) =>
  api.post(`/api/review/${cardId}`, { rating, durationMs, clientId }).then((body) => body?.data);

const undo = (reviewId) => api.post("/api/review/undo", { reviewId }).then((body) => body?.data);

/** { dueNow, dueToday, newAvailable, toStudyNow, reviewedToday, streak, retention, forecast: [{ day, count }] } */
const getStats = () => api.get("/api/review/stats").then((body) => body?.data);

const reviewService = { getQueue, rate, undo, getStats };

export default reviewService;
