import express from 'express';
import {
    getFlashcards,
    getAllFlashcardSets,
    reviewFlashcard,
    toggleStarFlashcard,
    deleteFlashcardSet,
    addCard,
    updateCard,
    deleteCard,
} from '../controllers/flashcardController.js';
import protect from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

router.get('/', getAllFlashcardSets);
router.put('/cards/:cardId', updateCard);
router.delete('/cards/:cardId', deleteCard);
router.post('/:setId/cards', addCard);
router.get('/:documentId', getFlashcards);
router.post('/:cardId/review', reviewFlashcard);
router.put('/:cardId/star', toggleStarFlashcard);
router.delete('/:id', deleteFlashcardSet);

export default router; 