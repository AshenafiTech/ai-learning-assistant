import express from 'express';
import {
    getAllQuizzes,
    getQuizzes,
    getQuizById,
    startAttempt,
    getAttempt,
    answerQuestion,
    submitAttempt,
    listAttempts,
    explainAnswer,
    cardsFromMistakes,
    submitQuiz,
    getQuizResults,
    deleteQuiz,
} from '../controllers/quizController.js';
import protect from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

router.get('/', getAllQuizzes);

// Attempts (before "/:documentId", which would otherwise match "attempts")
router.get('/attempts/:attemptId', getAttempt);
router.put('/attempts/:attemptId/answers/:questionIndex', answerQuestion);
router.post('/attempts/:attemptId/answers/:questionIndex/explain', explainAnswer);
router.post('/attempts/:attemptId/submit', submitAttempt);
router.post('/attempts/:attemptId/cards', cardsFromMistakes);

router.get('/quiz/:id', getQuizById);
router.post('/:id/attempts', startAttempt);
router.get('/:id/attempts', listAttempts);
router.post('/:id/submit', submitQuiz);
router.get('/:id/results', getQuizResults);
router.get('/:documentId', getQuizzes);
router.delete('/:id', deleteQuiz);

export default router;
