import Flashcard from "../models/Flashcard.js";
import ReviewLog from "../models/ReviewLog.js";
import { applyReview, isNew, Rating } from "../utils/srs.js";
import { httpError } from "../utils/httpError.js";

// Add due/new counts so deck lists can show "N due"
const withDueCounts = (set) => {
    const now = new Date();
    const plain = set.toObject ? set.toObject() : set;
    let dueCount = 0;
    let newCount = 0;
    for (const card of plain.cards || []) {
        if (isNew(card)) newCount += 1;
        else if (new Date(card.srs.dueAt) <= now) dueCount += 1;
    }
    return { ...plain, dueCount, newCount };
};

// @desc Get all flashcards for a document
// @route GET /api/flashcards/document/:documentId
// @access Private
export const getFlashcards = async (req, res, next) => {
    try {
        const flashcards = await Flashcard.find({ 
            userId: req.user.id,
            documentId: req.params.documentId, 
        })
            .populate('documentId', 'title fileName')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: flashcards.length,
            data: flashcards.map(withDueCounts),
        });
    } catch (error) {
        next(error);    
    }
};

// @desc Get all flashcard sets for the user
// @route GET /api/flashcards
// @access Private
export const getAllFlashcardSets = async (req, res, next) => {
    try {
        const flashcardSets = await Flashcard.find({ userId: req.user.id })
            .populate('documentId', 'title fileName')
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: flashcardSets.length,
            data: flashcardSets.map(withDueCounts),
        });
        
    } catch (error) {
        next(error);    
    }
};

// @desc Mark flashcard as reviewed
// @route POST /api/flashcards/:cardId/review
// @access Private
export const reviewFlashcard = async (req, res, next) => {
    try {
        // "Mark reviewed" counts as remembering the card ("Good") in the spaced-repetition schedule
        await applyReview({ user: req.user, cardId: req.params.cardId, rating: Rating.Good });
        const flashCardSet = await Flashcard.findOne({ userId: req.user._id, 'cards._id': req.params.cardId });
        res.status(200).json({
            success: true,
            data: withDueCounts(flashCardSet),
            message: 'Flashcard reviewed successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Toggle star/favourite on flashcard
// @route PUT /api/flashcards/:cardId/star
// @access Private
export const toggleStarFlashcard = async (req, res, next) => { 
    try {
        const { cardId } = req.params;

        if (!cardId || !cardId.match(/^[0-9a-fA-F]{24}$/)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid card id',
                status: 400,
            });
        }

        const flashCardSet = await Flashcard.findOne({
            userId: req.user.id,
            'cards._id': cardId,
        });

        if (!flashCardSet) {
            return res.status(404).json({ 
                success: false, 
                error: 'Flashcard set or card not found',
                status: 404,
            });
        }

        const cardIndex = flashCardSet.cards.findIndex(card => card._id.toString() === cardId);
        
        if (cardIndex === -1) {
            return res.status(404).json({ 
                success: false, 
                error: 'Card not found in set',
                statusCode: 404,
            });
        }

        // Toggle star status
        flashCardSet.cards[cardIndex].isStarred = !flashCardSet.cards[cardIndex].isStarred;

        await flashCardSet.save();

        res.status(200).json({
            success: true,
            data: flashCardSet,
            message: `Flashcard ${flashCardSet.cards[cardIndex].isStarred ? 'starred' : 'unstarred'} successfully`,
        });
        
    } catch (error) {
        next(error);    
    }
};

// @desc Delete a flashcard set
// @route DELETE /api/flashcards/:id
// @access Private
export const deleteFlashcardSet = async (req, res, next) => { 
    try {
        const flashCardSet = await Flashcard.findOne({
            _id: req.params.id,
            userId: req.user.id,
        });

        if (!flashCardSet) {
            return res.status(404).json({ 
                success: false, 
                error: 'Flashcard set not found',
                statusCode: 404,
            });
        }

        await flashCardSet.deleteOne();
        await ReviewLog.deleteMany({ userId: req.user._id, deckId: flashCardSet._id });
        
        res.status(200).json({
            success: true,
            message: 'Flashcard set deleted successfully',
        });
        
    } catch (error) {
        next(error);    
    }
};

const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

// @desc Add a card to a set
// @route POST /api/flashcards/:setId/cards   body: { question, answer }
export const addCard = async (req, res, next) => {
    try {
        const question = cleanText(req.body?.question, 1000);
        const answer = cleanText(req.body?.answer, 2000);
        if (!question || !answer) throw httpError(400, 'Please provide a question and an answer');
        const set = await Flashcard.findOne({ _id: req.params.setId, userId: req.user._id });
        if (!set) throw httpError(404, 'Flashcard set not found');
        if (set.cards.length >= 500) throw httpError(400, 'A set can hold at most 500 cards');
        set.cards.push({ question, answer, difficulty: ['easy', 'medium', 'hard'].includes(req.body?.difficulty) ? req.body.difficulty : 'medium' });
        await set.save();
        res.status(201).json({ success: true, data: withDueCounts(set), card: set.cards.at(-1) });
    } catch (error) {
        next(error);
    }
};

// @desc Edit a card's text (keeps its review schedule)
// @route PUT /api/flashcards/cards/:cardId   body: { question?, answer? }
export const updateCard = async (req, res, next) => {
    try {
        const set = await Flashcard.findOne({ userId: req.user._id, 'cards._id': req.params.cardId });
        const card = set?.cards.id(req.params.cardId);
        if (!card) throw httpError(404, 'Card not found');
        const question = cleanText(req.body?.question, 1000);
        const answer = cleanText(req.body?.answer, 2000);
        if (req.body?.question !== undefined && !question) throw httpError(400, 'The question cannot be empty');
        if (req.body?.answer !== undefined && !answer) throw httpError(400, 'The answer cannot be empty');
        if (question) card.question = question;
        if (answer) card.answer = answer;
        await set.save();
        res.status(200).json({ success: true, data: withDueCounts(set), card });
    } catch (error) {
        next(error);
    }
};

// @desc Delete one card
// @route DELETE /api/flashcards/cards/:cardId
export const deleteCard = async (req, res, next) => {
    try {
        const set = await Flashcard.findOne({ userId: req.user._id, 'cards._id': req.params.cardId });
        if (!set) throw httpError(404, 'Card not found');
        set.cards.pull({ _id: req.params.cardId });
        await set.save();
        await ReviewLog.deleteMany({ userId: req.user._id, cardId: req.params.cardId });
        res.status(200).json({ success: true, data: withDueCounts(set) });
    } catch (error) {
        next(error);
    }
};
