import express from 'express';
import protect from '../middleware/auth.js';
import { listTracks, getTrackHome, startPractice, startMock, reportQuestion } from '../controllers/prepController.js';

const router = express.Router();

router.use(protect);

router.get('/', listTracks);
router.get('/:track', getTrackHome);
router.post('/:track/practice', startPractice);
router.post('/:track/mock', startMock);
router.post('/:track/report', reportQuestion);

export default router;
