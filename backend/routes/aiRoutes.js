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
    generateStudyTool,
    getStudyTool,
    requireAudio,
    generateAudioOverview,
    getAudioOverview,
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
router.post('/generate-study-guide', requireQuota('generate'), generateStudyTool('guide'));
router.get('/study-guide/:documentId', getStudyTool('guide'));
router.post('/generate-mind-map', requireQuota('generate'), generateStudyTool('mindmap'));
router.get('/mind-map/:documentId', getStudyTool('mindmap'));
router.post('/generate-audio', requireAudio, requireQuota('audio'), generateAudioOverview);
router.get('/audio/:documentId', getAudioOverview);

export default router;