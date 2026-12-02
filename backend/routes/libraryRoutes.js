import express from 'express';
import { listLibrary, getLibraryItem, addLibraryItem } from '../controllers/libraryController.js';
import protect from '../middleware/auth.js';

const router = express.Router();

// Browsing is public so visitors can explore before signing up
router.get('/', listLibrary);
router.get('/:slug', getLibraryItem);

// Adding a topic to your documents requires an account
router.post('/:slug/add', protect, addLibraryItem);

export default router;
