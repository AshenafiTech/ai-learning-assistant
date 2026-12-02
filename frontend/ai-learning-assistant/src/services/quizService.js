import { api } from "../lib/api";
import { API_PATHS } from "../utils/apiPaths";

// { success, count, data: quizzes[] } — all of the user's quizzes, newest first (answers hidden)
const getAllQuizzes = () => api.get(API_PATHS.QUIZZES.GET_ALL_QUIZZES);

const getQuizzesForDocument = (documentId) => api.get(API_PATHS.QUIZZES.GET_QUIZZES_FOR_DOC(documentId));

const getQuizById = (quizId) => api.get(API_PATHS.QUIZZES.GET_QUIZ_BY_ID(quizId));

const submitQuiz = (quizId, answers) => api.post(API_PATHS.QUIZZES.SUBMIT_QUIZ(quizId), { answers });

const getQuizResults = (quizId) => api.get(API_PATHS.QUIZZES.GET_QUIZ_RESULTS(quizId));

const deleteQuiz = (quizId) => api.delete(API_PATHS.QUIZZES.DELETE_QUIZ(quizId));

const quizService = { getAllQuizzes, getQuizzesForDocument, getQuizById, submitQuiz, getQuizResults, deleteQuiz };

export default quizService;
