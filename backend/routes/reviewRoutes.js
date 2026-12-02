import express from 'express';
import { getQueue, rateCard, undoLastReview, getReviewStats } from '../controllers/reviewController.js';
import protect from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.get('/queue', getQueue);
router.get('/stats', getReviewStats);
router.post('/undo', undoLastReview);
router.post('/:cardId', rateCard);

export default router;
