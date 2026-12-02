import { api } from "../lib/api";
import { API_PATHS } from "../utils/apiPaths";

const P = API_PATHS.QUIZZES;
const data = (body) => body?.data;
// Attempt views carry the server's time: remember how far this device's clock is off (for exam timers)
const attempt = (body) => {
  const view = body?.data;
  if (!view) return view;
  const offset = view.serverNow ? new Date(view.serverNow).getTime() - Date.now() : 0;
  return { ...view, clockOffsetMs: Number.isFinite(offset) ? offset : 0 };
};
const list = (body) => (Array.isArray(body?.data) ? body.data : []);

/*
 * Quizzes never include answers. Each comes with attempt info:
 * { attemptCount, bestScore, score, completedAt, inProgress: { attemptId, mode, answered, startedAt } | null }
 */

// All of the user's quizzes, newest first (documentId populated as { _id, title })
const getAllQuizzes = () => api.get(P.GET_ALL_QUIZZES).then(list);

const getQuizzesForDocument = (documentId) => api.get(P.GET_QUIZZES_FOR_DOC(documentId)).then(list);

const getQuizById = (quizId) => api.get(P.GET_QUIZ_BY_ID(quizId)).then(data);

const deleteQuiz = (quizId) => api.delete(P.DELETE_QUIZ(quizId));

/*
 * Attempt view: { _id, quizId, documentId, title, mode, status, timeLimitSec, deadline, startedAt,
 * completedAt, durationMs, totalQuestions, points, score, answers: [...], questions: [...] }.
 * Questions carry correctAnswer/explanation/page once graded (practice) or completed.
 */

// Starts an attempt, or resumes the unfinished one ({ ...view, resumed })
const startAttempt = (quizId, { mode, timeLimitSec } = {}) =>
  api.post(P.ATTEMPTS(quizId), { mode, ...(timeLimitSec ? { timeLimitSec } : {}) }).then(attempt);

// Completed attempts, newest first
const listAttempts = (quizId) => api.get(P.ATTEMPTS(quizId)).then(list);

// The view plus document: { _id, title, sourceType }
const getAttempt = (attemptId) => api.get(P.ATTEMPT(attemptId)).then(attempt);

// Exam: saves. Practice: grades and locks ({ grade, points, feedback, gradedBy, correctAnswer, explanation, page })
const answerQuestion = (attemptId, questionIndex, response) =>
  api.put(P.ANSWER(attemptId, questionIndex), { response }).then(data);

const submitAttempt = (attemptId) => api.post(P.SUBMIT_ATTEMPT(attemptId)).then(attempt);

// { text (Markdown with [S1] markers), sources: [{ id, chunkIndex, page, quote }] }
const explainAnswer = (attemptId, questionIndex) => api.post(P.EXPLAIN(attemptId, questionIndex)).then(data);

// { deckId, added, total }
const cardsFromMistakes = (attemptId, questionIndexes) =>
  api.post(P.CARDS_FROM_MISTAKES(attemptId), questionIndexes ? { questionIndexes } : {}).then(data);

const quizService = {
  getAllQuizzes,
  getQuizzesForDocument,
  getQuizById,
  deleteQuiz,
  startAttempt,
  listAttempts,
  getAttempt,
  answerQuestion,
  submitAttempt,
  explainAnswer,
  cardsFromMistakes,
};

export default quizService;
