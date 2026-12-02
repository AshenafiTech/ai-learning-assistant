import express from 'express';
import {
    createUploadToken,
    createDocument,
    getDocuments,
    getDocument,
    deleteDocument,
} from '../controllers/documentController.js';
import protect from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

// Step 1: browser asks for a short-lived token to upload the PDF straight to Vercel Blob
router.post('/upload-token', createUploadToken);
// Step 2: browser registers the uploaded file; we extract its text
router.post('/', createDocument);

router.get('/', getDocuments);
router.get('/:id', getDocument);
router.delete('/:id', deleteDocument);

export default router;
