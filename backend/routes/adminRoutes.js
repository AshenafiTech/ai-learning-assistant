import express from 'express';
import protect from '../middleware/auth.js';
import requireAdmin from '../middleware/admin.js';
import { listReports, setQuestionStatus, setReportStatus } from '../controllers/adminController.js';

const router = express.Router();

// Admins only (ADMIN_EMAILS); everyone else gets 404
router.use(protect, requireAdmin);

router.get('/reports', listReports);
router.put('/reports/question', setQuestionStatus);
router.put('/reports/:id', setReportStatus);

export default router;
