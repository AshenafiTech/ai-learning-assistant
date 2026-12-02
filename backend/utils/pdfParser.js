import { extractText, getDocumentProxy } from 'unpdf';

/**
 * Extract text content from PDF bytes.
 * @param {Uint8Array|ArrayBuffer|Buffer} data - Raw PDF bytes
 * @returns {Promise<{text: string, numPages: number}>}
 */
export const extractTextFromPdf = async (data) => {
    const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data);
    const pdf = await getDocumentProxy(bytes);

    try {
        const { totalPages, text } = await extractText(pdf, { mergePages: true });
        return { text: text || '', numPages: totalPages || 0 };
    } finally {
        await pdf.destroy?.().catch?.(() => {});
    }
};
