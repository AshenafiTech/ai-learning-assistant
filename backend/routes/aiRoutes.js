import express from 'express';
import {
    generateFlashcards,
    generateQuiz,
    generateSummary,
    chat,
    chatStream,
    explainConcept,
    getChatHistory,
    clearChatHistory,
    getSavedSummary,
} from '../controllers/aiController.js';
import protect from '../middleware/auth.js';
import { requireQuota } from '../middleware/quota.js';

const router = express.Router();

router.use(protect);

router.post('/generate-flashcards', requireQuota('generate'), generateFlashcards);
router.post('/generate-quiz', requireQuota('generate'), generateQuiz);
router.post('/generate-summary', requireQuota('generate'), generateSummary);
router.post('/chat', requireQuota('chat'), chat);
router.post('/chat/stream', requireQuota('chat'), chatStream);
router.post('/explain-concept', requireQuota('chat'), explainConcept);
router.get('/chat-history/:documentId', getChatHistory);
router.delete('/chat-history/:documentId', clearChatHistory);
router.get('/summary/:documentId', getSavedSummary);

export default router;