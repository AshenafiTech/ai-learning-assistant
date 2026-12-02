import Document from '../models/Document.js';
import { chunkText, selectContext } from './textChunker.js';
import { httpError } from './httpError.js';

/** A ready document owned by the user, with its text (404 otherwise). */
export const loadReadyDocument = async (documentId, userId) => {
    if (!documentId) throw httpError(400, 'Please provide documentId');
    if (!/^[0-9a-fA-F]{24}$/.test(String(documentId))) throw httpError(404, 'Document not found or not processed yet');

    const document = await Document.findOne({ _id: documentId, userId, status: 'ready' });
    if (!document) throw httpError(404, 'Document not found or not processed yet');

    if (!(document.extractedText || '').trim()) {
        throw httpError(422, 'This document has no readable text to study from');
    }
    return document;
};

/** The document's chunks (older documents without stored chunks are chunked on the fly). */
export const getChunks = (document) =>
    document.chunks?.length ? document.chunks : chunkText(document.extractedText || '', 500, 50);

/**
 * Document text for generating study material, with "[Page N]" markers for PDFs so the model can
 * say which page each item comes from. With a topic, only the matching parts (~30k characters).
 */
export const studyText = (document, topic = '') => {
    const chunks = getChunks(document);
    const picked = topic
        ? selectContext(chunks, topic, { shortDocumentChars: 30000, budgetChars: 30000, wholeDocumentChars: 60000, maxChunks: 40 })
        : chunks;
    if (!picked.some((c) => c.pageNumber > 0)) return picked.map((c) => c.content).join('\n\n');

    let text = '';
    let lastPage = 0;
    for (const chunk of picked) {
        if (chunk.pageNumber !== lastPage) {
            text += `${text ? '\n\n' : ''}[Page ${chunk.pageNumber}]\n`;
            lastPage = chunk.pageNumber;
        } else {
            text += '\n';
        }
        text += chunk.content;
    }
    return text;
};
