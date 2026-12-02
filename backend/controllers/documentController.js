import mongoose from 'mongoose';
import { handleUpload } from '@vercel/blob/client';
import { del } from '@vercel/blob';
import Document from '../models/Document.js';
import Flashcard from '../models/Flashcard.js';
import Quiz from '../models/Quiz.js';
import ChatHistory from '../models/ChatHistory.js';
import { extractTextFromPdf } from '../utils/pdfParser.js';
import { chunkText } from '../utils/textChunker.js';
import { httpError } from '../utils/httpError.js';

const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE, 10) || 10 * 1024 * 1024; // 10 MB

// Blob tokens look like vercel_blob_rw_<storeId>_<secret>; public URLs are https://<storeId>.public.blob.vercel-storage.com/...
const getBlobStoreId = () => {
    const token = process.env.BLOB_READ_WRITE_TOKEN || '';
    const match = token.match(/^vercel_blob_rw_([^_]+)_/);
    return match ? match[1].toLowerCase() : null;
};

const isOwnBlobUrl = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:') return false;
        if (!url.hostname.endsWith('.public.blob.vercel-storage.com')) return false;
        if (!url.pathname.startsWith('/documents/')) return false;
        const storeId = getBlobStoreId();
        return !storeId || url.hostname.split('.')[0].toLowerCase() === storeId;
    } catch {
        return false;
    }
};

const deleteBlobQuietly = async (url) => {
    if (!url || !isOwnBlobUrl(url)) return;
    await del(url).catch(err => console.error('Failed to delete blob:', err.message));
};

// @desc Issue a client upload token so the browser can upload a PDF directly to Vercel Blob
// @route POST /api/documents/upload-token
// @access Private
export const createUploadToken = async (req, res, next) => {
    try {
        const json = await handleUpload({
            body: req.body,
            request: req,
            onBeforeGenerateToken: async (pathname) => {
                if (!pathname.startsWith('documents/') || !pathname.toLowerCase().endsWith('.pdf')) {
                    throw new Error('Only PDF files can be uploaded');
                }
                return {
                    allowedContentTypes: ['application/pdf'],
                    maximumSizeInBytes: MAX_FILE_SIZE,
                    addRandomSuffix: true,
                    tokenPayload: JSON.stringify({ userId: String(req.user._id) }),
                };
            },
        });
        res.status(200).json(json);
    } catch (error) {
        next(httpError(400, error.message || 'Could not start the upload'));
    }
};

// @desc Register an uploaded PDF, extract its text and store it
// @route POST /api/documents
// @access Private
export const createDocument = async (req, res, next) => {
    const { title, fileUrl, fileName } = req.body || {};

    try {
        if (!fileUrl || !isOwnBlobUrl(fileUrl)) {
            throw httpError(400, 'Please upload a PDF file');
        }
        if (!title || !String(title).trim()) {
            await deleteBlobQuietly(fileUrl);
            throw httpError(400, 'Please provide a title for the document');
        }

        const existing = await Document.findOne({ filePath: fileUrl });
        if (existing) {
            throw httpError(409, 'This file has already been added');
        }

        // Download the uploaded PDF and extract its text
        const response = await fetch(fileUrl);
        if (!response.ok) {
            throw httpError(400, 'Uploaded file could not be found. Please upload it again.');
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > MAX_FILE_SIZE) {
            await deleteBlobQuietly(fileUrl);
            throw httpError(400, `File is too large (max ${Math.round(MAX_FILE_SIZE / 1024 / 1024)} MB)`);
        }

        let text = '';
        try {
            ({ text } = await extractTextFromPdf(bytes));
        } catch (error) {
            console.error('PDF extraction failed:', error);
            await deleteBlobQuietly(fileUrl);
            throw httpError(422, 'This file could not be read as a PDF. Please try a different file.');
        }

        if (!text.trim()) {
            await deleteBlobQuietly(fileUrl);
            throw httpError(422, 'No selectable text was found in this PDF (it may be a scanned image). Please upload a text-based PDF.');
        }

        const document = await Document.create({
            userId: req.user._id,
            title: String(title).trim().slice(0, 200),
            fileName: String(fileName || 'document.pdf').slice(0, 255),
            filePath: fileUrl,
            fileSize: bytes.byteLength,
            extractedText: text,
            chunks: chunkText(text, 500, 50),
            status: 'ready',
        });

        const data = document.toObject();
        delete data.extractedText;
        delete data.chunks;

        res.status(201).json({
            success: true,
            data,
            message: 'Document uploaded successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Get all documents for the user
// @route GET /api/documents
// @access Private
export const getDocuments = async (req, res, next) => {
    try {
        const documents = await Document.aggregate([
            { $match: { userId: new mongoose.Types.ObjectId(String(req.user._id)) } },
            { $project: { extractedText: 0, chunks: 0 } },
            {
                $lookup: {
                    from: 'flashcards',
                    localField: '_id',
                    foreignField: 'documentId',
                    pipeline: [{ $project: { _id: 1 } }],
                    as: 'flashcardSets',
                },
            },
            {
                $lookup: {
                    from: 'quizzes',
                    localField: '_id',
                    foreignField: 'documentId',
                    pipeline: [{ $project: { _id: 1 } }],
                    as: 'quizzes',
                },
            },
            {
                $addFields: {
                    flashcardSetCount: { $size: '$flashcardSets' },
                    quizCount: { $size: '$quizzes' },
                },
            },
            { $project: { flashcardSets: 0, quizzes: 0 } },
            { $sort: { uploadDate: -1 } },
        ]);

        res.status(200).json({
            success: true,
            count: documents.length,
            data: documents,
        });
    } catch (error) {
        next(error);
    }
};

// @desc Get single document by ID
// @route GET /api/documents/:id
// @access Private
export const getDocument = async (req, res, next) => {
    try {
        const document = await Document.findOneAndUpdate(
            { _id: req.params.id, userId: req.user._id },
            { lastAccessed: Date.now() },
            { new: true, projection: { chunks: 0 } }
        );

        if (!document) {
            throw httpError(404, 'Document not found');
        }

        const [flashcardCount, quizCount] = await Promise.all([
            Flashcard.countDocuments({ documentId: document._id, userId: req.user._id }),
            Quiz.countDocuments({ documentId: document._id, userId: req.user._id }),
        ]);

        const documentData = document.toObject();
        documentData.flashcardCount = flashcardCount;
        documentData.quizCount = quizCount;
        // Files uploaded to the old server's local disk no longer exist
        documentData.fileAvailable = isOwnBlobUrl(document.filePath);

        res.status(200).json({
            success: true,
            data: documentData,
        });
    } catch (error) {
        next(error);
    }
};

// @desc Delete document by ID (and everything generated from it)
// @route DELETE /api/documents/:id
// @access Private
export const deleteDocument = async (req, res, next) => {
    try {
        const document = await Document.findOneAndDelete({
            _id: req.params.id,
            userId: req.user._id,
        });

        if (!document) {
            throw httpError(404, 'Document not found');
        }

        const filter = { documentId: document._id, userId: req.user._id };
        await Promise.all([
            Flashcard.deleteMany(filter),
            Quiz.deleteMany(filter),
            ChatHistory.deleteMany(filter),
            deleteBlobQuietly(document.filePath),
        ]);

        res.status(200).json({
            success: true,
            message: 'Document deleted successfully',
        });
    } catch (error) {
        next(error);
    }
};
