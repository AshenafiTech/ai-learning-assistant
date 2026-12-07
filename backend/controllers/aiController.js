import Document from '../models/Document.js';
import Flashcard from '../models/Flashcard.js';
import Quiz from '../models/Quiz.js';
import { createUIMessageStream, generateId, pipeUIMessageStreamToResponse, toUIMessageStream } from 'ai';
import ChatHistory from '../models/ChatHistory.js';
import StudyAsset, { audioUrls } from '../models/StudyAsset.js';
import { deleteBlobsQuietly, putAudio } from '../utils/blob.js';
import * as aiService from '../utils/aiService.js';
import { findRelevantChunks, selectContext } from '../utils/textChunker.js';
import { getChunks, loadReadyDocument, studyText } from '../utils/documentText.js';
import { weakSpotsFor } from '../utils/weakSpots.js';
import { citedSources, publicSource, stripCitations, toSources } from '../utils/citations.js';
import { httpError } from '../utils/httpError.js';

const clampInt = (value, fallback, min, max) => {
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
};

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
const QUESTION_TYPES = ['mcq', 'truefalse', 'short'];
const DIFFICULTIES = ['mixed', 'easy', 'medium', 'hard'];

export const generateQuiz = async (req, res, next) => {
    try {
        const { documentId, title } = req.body;
        const numQuestions = clampInt(req.body.numQuestions, 5, 1, 20);
        const types = Array.isArray(req.body.types)
            ? [...new Set(req.body.types.filter((t) => QUESTION_TYPES.includes(t)))]
            : ['mcq'];
        if (!types.length) throw httpError(400, 'Choose at least one question type');
        const difficulty = DIFFICULTIES.includes(req.body.difficulty) ? req.body.difficulty : 'mixed';
        const topic = typeof req.body.topic === 'string' ? req.body.topic.trim().slice(0, 200) : '';
        const focus = req.body.focus === 'weak' ? 'weak' : 'all';

        const document = await loadReadyDocument(documentId, req.user._id);
        const weakSpots = focus === 'weak' ? await weakSpotsFor(req.user._id, document._id) : [];
        if (focus === 'weak' && !weakSpots.length) {
            throw httpError(400, 'No weak spots yet: take a quiz or review some flashcards for this document first.');
        }

        const questions = await aiService.generateQuiz(studyText(document, topic), {
            count: numQuestions, types, difficulty, topic, weakSpots, language: req.user.language,
        });
        if (questions.length === 0) {
            throw httpError(502, 'The AI did not return any valid questions. Please try again.');
        }

        const quiz = await Quiz.create({
            userId: req.user._id,
            documentId: document._id,
            title: (title && String(title).trim().slice(0, 200)) || `${document.title} — ${req.user.language === 'am' ? 'ፈተና' : 'Quiz'}`,
            questions,
            totalQuestions: questions.length,
            settings: { difficulty, types, topic, focus },
            userAnswers: [],
            score: 0,
        });

        // Don't reveal answers: they come with the results of an attempt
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
        const language = req.user.language || 'en';
        const summary = await aiService.generateSummary(document.extractedText, { language });

        const asset = await StudyAsset.findOneAndUpdate(
            { documentId: document._id, type: 'summary', language },
            { $set: { userId: req.user._id, content: summary } },
            { upsert: true, new: true }
        );

        res.status(200).json({
            success: true,
            data: {
                documentId: document._id,
                title: document.title,
                summary,
                language,
                updatedAt: asset.updatedAt,
            },
            message: 'Summary generated successfully',
        });
    } catch (error) {
        next(error);
    }
};

const MAX_MESSAGE_CHARS = 4000;

/** The question text from `{ text }` or a UI message `{ message: { parts: [{ type: 'text', text }] } }`. */
const questionFrom = (body) => {
    if (typeof body.question === 'string') return body.question.trim();
    if (typeof body.text === 'string') return body.text.trim();
    const parts = Array.isArray(body.message?.parts) ? body.message.parts : [];
    return parts.filter((p) => p?.type === 'text' && typeof p.text === 'string').map((p) => p.text).join('\n').trim();
};

/**
 * Load the conversation and prepare the question: retrieve sources and add the user's message.
 * A message id that is already in the history (a retry, or "regenerate") replaces that attempt.
 */
const prepareChat = async (req) => {
    const { documentId } = req.body;
    const question = questionFrom(req.body);
    if (!documentId || !question) throw httpError(400, 'Please provide documentId and a question');
    if (question.length > MAX_MESSAGE_CHARS) throw httpError(400, `Questions can be up to ${MAX_MESSAGE_CHARS} characters`);

    const rawId = req.body.message?.id ?? req.body.messageId;
    const messageId = typeof rawId === 'string' && rawId.length > 0 && rawId.length <= 100 ? rawId : generateId();

    const document = await loadReadyDocument(documentId, req.user._id);
    const owner = { userId: req.user._id, documentId: document._id };
    let chatHistory = await ChatHistory.findOne(owner).lean();
    if (!chatHistory) {
        try {
            chatHistory = (await ChatHistory.create({ ...owner, messages: [] })).toObject();
        } catch (error) {
            if (error?.code !== 11000) throw error;
            chatHistory = await ChatHistory.findOne(owner).lean(); // a parallel request created it
        }
    }

    let messages = chatHistory.messages;
    const existing = messages.findIndex((m) => m.messageId === messageId);
    if (existing !== -1) {
        messages = messages.slice(0, existing);
        await ChatHistory.updateOne({ _id: chatHistory._id }, { $set: { messages } });
    }

    const history = messages.map((m) => ({ role: m.role, content: stripCitations(m.content) }));
    const previousQuestion = [...history].reverse().find((m) => m.role === 'user')?.content || '';
    // Follow-ups ("explain that more") reuse the previous question's terms for retrieval
    const sources = toSources(selectContext(getChunks(document), `${question}\n${previousQuestion}`));

    await ChatHistory.updateOne(
        { _id: chatHistory._id },
        { $push: { messages: { role: 'user', content: question, messageId, timestamp: new Date() } } }
    );

    return { document, chatId: chatHistory._id, messageId, history, question, sources };
};

const saveAnswer = (chatId, { answer, messageId, sources }) =>
    ChatHistory.updateOne({ _id: chatId }, {
        $push: {
            messages: {
                role: 'assistant',
                content: answer,
                messageId,
                timestamp: new Date(),
                relevantChunks: sources.map((s) => s.chunkIndex),
                sources,
            },
        },
    });

/** Remove the unanswered question so the student can simply ask again. */
const dropQuestion = (chatId, messageId) =>
    ChatHistory.updateOne({ _id: chatId }, { $pull: { messages: { messageId } } })
        .catch((err) => console.error('Failed to update chat history:', err.message));

// @desc Chat about a document, streaming a cited answer (AI SDK UI message stream)
// @route POST /api/ai/chat/stream
// @access Private
export const chatStream = async (req, res, next) => {
    let prepared;
    try {
        prepared = await prepareChat(req);
    } catch (error) {
        return next(error);
    }
    const { document, chatId, messageId, history, question, sources } = prepared;

    // Stop generating (and spending quota) when the student closes the page or presses Stop
    const abort = new AbortController();
    res.on('close', () => {
        if (!res.writableFinished) abort.abort();
    });

    const assistantId = generateId();
    const onError = (error) => aiService.friendlyAiMessage(error);

    const stream = createUIMessageStream({
        onError,
        execute: async ({ writer }) => {
            writer.write({ type: 'start', messageId: assistantId });
            writer.write({ type: 'data-sources', id: 'sources', data: { sources: sources.map(publicSource) } });

            let answer = '';
            let failed = false;
            try {
                const result = aiService.streamChat({
                    question, sources, history, title: document.title, language: req.user.language, abortSignal: abort.signal,
                });
                for await (const chunk of toUIMessageStream({ stream: result.stream, sendStart: false, sendFinish: false, onError })) {
                    if (chunk.type === 'text-delta') answer += chunk.delta;
                    if (chunk.type === 'error') failed = true;
                    writer.write(chunk);
                }
            } catch (error) {
                if (!answer.trim()) {
                    req.refundQuota?.();
                    await dropQuestion(chatId, messageId);
                }
                throw error; // reported to the client by onError
            }

            answer = answer.trim();
            if (!answer) {
                req.refundQuota?.();
                await dropQuestion(chatId, messageId);
                writer.setOutcome({ status: failed ? 'failed' : 'aborted' });
                return;
            }

            const cited = citedSources(answer, sources);
            await saveAnswer(chatId, { answer, messageId: assistantId, sources: cited });
            if (abort.signal.aborted) {
                // The student stopped or left: keep the partial answer, nobody is listening anymore
                writer.setOutcome({ status: 'aborted' });
                return;
            }
            writer.write({ type: 'data-sources', id: 'sources', data: { sources: cited } });
            writer.write({ type: 'finish' });
            writer.setOutcome({ status: 'completed' });
        },
    });

    try {
        await pipeUIMessageStreamToResponse({ response: res, stream, keepAliveMs: 15000 });
    } catch (error) {
        console.error('Chat stream failed:', error);
    }
};

// @desc Chat about a document (single JSON response)
// @route POST /api/ai/chat
// @access Private
export const chat = async (req, res, next) => {
    let prepared;
    try {
        prepared = await prepareChat(req);
        const { document, chatId, history, question, sources } = prepared;

        const answer = (await aiService.chatWithContext({
            question, sources, history, title: document.title, language: req.user.language,
        }))?.trim() || '(no answer)';
        const cited = citedSources(answer, sources);
        const messageId = generateId();
        await saveAnswer(chatId, { answer, messageId, sources: cited });

        res.status(200).json({
            success: true,
            data: {
                question,
                answer,
                messageId,
                sources: cited,
                relevantChunks: cited.map((s) => s.chunkIndex),
                chatHistoryId: chatId,
            },
            message: 'Chat response generated successfully',
        });
    } catch (error) {
        if (prepared) await dropQuestion(prepared.chatId, prepared.messageId);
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
        }).select('messages').lean();

        res.status(200).json({
            success: true,
            data: (chatHistory?.messages || []).map((m) => ({
                id: m.messageId || String(m._id),
                role: m.role,
                content: m.content,
                timestamp: m.timestamp,
                sources: m.sources || [],
            })),
            message: chatHistory ? 'Chat history retrieved successfully' : 'No chat history found for this document',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Clear the conversation about a document
// @route DELETE /api/ai/chat-history/:documentId
// @access Private
export const clearChatHistory = async (req, res, next) => {
    try {
        if (!/^[0-9a-fA-F]{24}$/.test(req.params.documentId)) throw httpError(400, 'Invalid document id');
        await ChatHistory.deleteOne({ userId: req.user._id, documentId: req.params.documentId });
        res.status(200).json({ success: true, message: 'Chat cleared' });
    } catch (error) {
        next(error);
    }
};

// Study tools saved per document and language, like summaries: [StudyAsset type, generator]
const STUDY_TOOLS = {
    guide: aiService.generateStudyGuide,
    mindmap: aiService.generateMindMap,
};

/** How many pages a PDF document has (0 for documents without pages, e.g. library notes). */
const pageCount = (document) => getChunks(document).reduce((max, chunk) => Math.max(max, chunk.pageNumber || 0), 0);

/**
 * POST handler that generates a study tool for a document and saves it.
 * @route POST /api/ai/generate-study-guide | /api/ai/generate-mind-map  { documentId }
 */
export const generateStudyTool = (type) => async (req, res, next) => {
    try {
        const document = await loadReadyDocument(req.body.documentId, req.user._id);
        const language = req.user.language === 'am' ? 'am' : 'en';
        const content = await STUDY_TOOLS[type](studyText(document), { language, pages: pageCount(document) });
        const asset = await StudyAsset.findOneAndUpdate(
            { documentId: document._id, type, language },
            { $set: { userId: req.user._id, content } },
            { upsert: true, new: true }
        );
        res.status(200).json({ success: true, data: { content, language, updatedAt: asset.updatedAt } });
    } catch (error) {
        next(error);
    }
};

/**
 * GET handler for a saved study tool (in the user's language when there is one), or null.
 * @route GET /api/ai/study-guide/:documentId | /api/ai/mind-map/:documentId
 */
export const getStudyTool = (type) => async (req, res, next) => {
    try {
        if (!/^[0-9a-fA-F]{24}$/.test(req.params.documentId)) throw httpError(400, 'Invalid document id');
        const assets = await StudyAsset.find({ userId: req.user._id, documentId: req.params.documentId, type })
            .sort({ updatedAt: -1 }).lean();
        const asset = assets.find((a) => a.language === (req.user.language || 'en')) || assets[0];
        res.status(200).json({
            success: true,
            data: asset ? { content: asset.content, language: asset.language, updatedAt: asset.updatedAt } : null,
        });
    } catch (error) {
        next(error);
    }
};

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

/** Audio overview routes answer 404 while the feature is off (AUDIO_OVERVIEWS). Use before the quota. */
export const requireAudio = (req, res, next) =>
    aiService.audioEnabled() ? next() : next(httpError(404, 'Audio overviews are not available'));

// @desc Make a ~2 minute spoken overview of a document (script by AI, read by a speech model)
// @route POST /api/ai/generate-audio  { documentId }
// @access Private (audio allowance)
export const generateAudioOverview = async (req, res, next) => {
    try {
        const document = await loadReadyDocument(req.body.documentId, req.user._id);
        const language = req.user.language === 'am' ? 'am' : 'en';
        const script = await aiService.generateAudioScript(studyText(document), { language });
        const { bytes, mediaType } = await aiService.speak(script);
        if (bytes.length > MAX_AUDIO_BYTES) throw httpError(502, 'Failed to record the audio overview. Please try again.');
        const url = await putAudio(bytes, mediaType);

        const filter = { documentId: document._id, type: 'audio', language };
        const previous = await audioUrls({ documentId: document._id, language });
        const asset = await StudyAsset.findOneAndUpdate(
            filter,
            { $set: { userId: req.user._id, content: { url, script, mediaType, bytes: bytes.length } } },
            { upsert: true, new: true }
        );
        await deleteBlobsQuietly(previous.filter((old) => old !== url));
        res.status(200).json({ success: true, data: { content: asset.content, language, updatedAt: asset.updatedAt } });
    } catch (error) {
        next(error);
    }
};

// @desc Whether audio overviews are on, and the saved one for a document (user's language first)
// @route GET /api/ai/audio/:documentId
// @access Private
export const getAudioOverview = async (req, res, next) => {
    try {
        if (!/^[0-9a-fA-F]{24}$/.test(req.params.documentId)) throw httpError(400, 'Invalid document id');
        const assets = await StudyAsset.find({ userId: req.user._id, documentId: req.params.documentId, type: 'audio' })
            .sort({ updatedAt: -1 }).lean();
        const asset = assets.find((a) => a.language === (req.user.language || 'en')) || assets[0];
        res.status(200).json({
            success: true,
            data: {
                enabled: aiService.audioEnabled(),
                audio: asset ? { content: asset.content, language: asset.language, updatedAt: asset.updatedAt } : null,
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc The saved summary of a document (in the user's language when available)
// @route GET /api/ai/summary/:documentId
// @access Private
export const getSavedSummary = async (req, res, next) => {
    try {
        if (!/^[0-9a-fA-F]{24}$/.test(req.params.documentId)) throw httpError(400, 'Invalid document id');
        const assets = await StudyAsset.find({ userId: req.user._id, documentId: req.params.documentId, type: 'summary' })
            .sort({ updatedAt: -1 }).lean();
        const asset = assets.find((a) => a.language === (req.user.language || 'en')) || assets[0];
        res.status(200).json({
            success: true,
            data: asset ? { summary: asset.content, language: asset.language, updatedAt: asset.updatedAt } : null,
        });
    } catch (error) {
        next(error);
    }
};
