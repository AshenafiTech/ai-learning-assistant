import Document from '../models/Document.js';
import Flashcard from '../models/Flashcard.js';
import Quiz from '../models/Quiz.js';
import ChatHistory from '../models/ChatHistory.js';
import * as aiService from '../utils/aiService.js';
import { chunkText, findRelevantChunks } from '../utils/textChunker.js';
import { httpError } from '../utils/httpError.js';

const clampInt = (value, fallback, min, max) => {
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
};

// Load a ready document owned by the current user, with its text
const loadReadyDocument = async (documentId, userId) => {
    if (!documentId) throw httpError(400, 'Please provide documentId');

    const document = await Document.findOne({ _id: documentId, userId, status: 'ready' });
    if (!document) throw httpError(404, 'Document not found or not processed yet');

    if (!(document.extractedText || '').trim()) {
        throw httpError(422, 'This document has no readable text to study from');
    }
    return document;
};

const getChunks = (document) =>
    document.chunks?.length ? document.chunks : chunkText(document.extractedText || '', 500, 50);

// @desc Generate flashcards for a document
// @route POST /api/ai/generate-flashcards
// @access Private
export const generateFlashcards = async (req, res, next) => {
    try {
        const { documentId } = req.body;
        const count = clampInt(req.body.count, 10, 1, 30);
        const document = await loadReadyDocument(documentId, req.user._id);

        const cards = await aiService.generateFlashcards(document.extractedText, count, { language: req.user.language });
        if (cards.length === 0) {
            throw httpError(502, 'The AI did not return any flashcards. Please try again.');
        }

        const flashcardSet = await Flashcard.create({
            userId: req.user._id,
            documentId: document._id,
            cards: cards.map(card => ({
                question: card.question,
                answer: card.answer,
                difficulty: card.difficulty,
                reviewCount: 0,
                isStarred: false,
            })),
        });

        res.status(201).json({
            success: true,
            data: flashcardSet,
            message: `${cards.length} flashcards generated successfully`,
        });
    } catch (error) {
        next(error);
    }
};

// @desc Generate quiz for a document
// @route POST /api/ai/generate-quiz
// @access Private
export const generateQuiz = async (req, res, next) => {
    try {
        const { documentId, title } = req.body;
        const numQuestions = clampInt(req.body.numQuestions, 5, 1, 20);
        const document = await loadReadyDocument(documentId, req.user._id);

        const questions = await aiService.generateQuiz(document.extractedText, numQuestions, { language: req.user.language });
        if (questions.length === 0) {
            throw httpError(502, 'The AI did not return any valid questions. Please try again.');
        }

        const quiz = await Quiz.create({
            userId: req.user._id,
            documentId: document._id,
            title: (title && String(title).trim()) || `${document.title} - Quiz`,
            questions,
            totalQuestions: questions.length,
            userAnswers: [],
            score: 0,
        });

        // Don't reveal answers until the quiz is submitted
        const { questions: fullQuestions, ...quizData } = quiz.toObject();
        res.status(201).json({
            success: true,
            data: {
                ...quizData,
                questions: fullQuestions.map(({ correctAnswer, explanation, ...question }) => question),
            },
            message: 'Quiz generated successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Generate summary for a document
// @route POST /api/ai/generate-summary
// @access Private
export const generateSummary = async (req, res, next) => {
    try {
        const document = await loadReadyDocument(req.body.documentId, req.user._id);
        const summary = await aiService.generateSummary(document.extractedText, { language: req.user.language });

        res.status(200).json({
            success: true,
            data: {
                documentId: document._id,
                title: document.title,
                summary,
            },
            message: 'Summary generated successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Chat about a document
// @route POST /api/ai/chat
// @access Private
export const chat = async (req, res, next) => {
    try {
        const { documentId } = req.body;
        const question = typeof req.body.question === 'string' ? req.body.question.trim() : '';
        if (!documentId || !question) {
            throw httpError(400, 'Please provide documentId and question');
        }

        const document = await loadReadyDocument(documentId, req.user._id);

        const relevantChunks = findRelevantChunks(getChunks(document), question, 4);
        const chunkIndices = relevantChunks.map(c => c.chunkIndex);

        let chatHistory = await ChatHistory.findOne({
            userId: req.user._id,
            documentId: document._id,
        });

        const answer = await aiService.chatWithContext(
            question,
            relevantChunks,
            chatHistory?.messages || [],
            { language: req.user.language }
        );

        if (!chatHistory) {
            chatHistory = new ChatHistory({
                userId: req.user._id,
                documentId: document._id,
                messages: [],
            });
        }

        chatHistory.messages.push(
            { role: 'user', content: question, timestamp: new Date(), relevantChunks: [] },
            { role: 'assistant', content: answer || '(no answer)', timestamp: new Date(), relevantChunks: chunkIndices }
        );
        await chatHistory.save();

        res.status(200).json({
            success: true,
            data: {
                question,
                answer,
                relevantChunks: chunkIndices,
                chatHistoryId: chatHistory._id,
            },
            message: 'Chat response generated successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Explain a concept from a document
// @route POST /api/ai/explain-concept
// @access Private
export const explainConcept = async (req, res, next) => {
    try {
        const { documentId } = req.body;
        const concept = typeof req.body.concept === 'string' ? req.body.concept.trim() : '';
        if (!documentId || !concept) {
            throw httpError(400, 'Please provide documentId and concept');
        }

        const document = await loadReadyDocument(documentId, req.user._id);

        const relevantChunks = findRelevantChunks(getChunks(document), concept, 3);
        const context = relevantChunks.map(c => c.content).join('\n\n');

        const explanation = await aiService.explainConcept(concept, context, { language: req.user.language });

        res.status(200).json({
            success: true,
            data: {
                concept,
                explanation,
                relevantChunks: relevantChunks.map(c => c.chunkIndex),
            },
            message: 'Explanation generated successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Get chat history for a document
// @route GET /api/ai/chat-history/:documentId
// @access Private
export const getChatHistory = async (req, res, next) => {
    try {
        const chatHistory = await ChatHistory.findOne({
            userId: req.user._id,
            documentId: req.params.documentId,
        }).select('messages');

        res.status(200).json({
            success: true,
            data: chatHistory?.messages || [],
            message: chatHistory ? 'Chat history retrieved successfully' : 'No chat history found for this document',
        });
    } catch (error) {
        next(error);
    }
};
