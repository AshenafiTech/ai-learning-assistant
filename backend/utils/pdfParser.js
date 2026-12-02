import { extractText, getDocumentProxy } from 'unpdf';

// Slide decks often use symbol-font bullets that extract as private-use characters ()
const cleanPageText = (page) => (page || '').replace(/[\uE000-\uF8FF]/g, '•');

/**
 * Extract text content from PDF bytes, page by page.
 * @param {Uint8Array|ArrayBuffer|Buffer} data - Raw PDF bytes
 * @returns {Promise<{text: string, pages: string[], numPages: number}>}
 */
export const extractTextFromPdf = async (data) => {
    const bytes = new Uint8Array(data);
    const pdf = await getDocumentProxy(bytes);

    try {
        const { totalPages, text } = await extractText(pdf, { mergePages: false });
        const pages = (Array.isArray(text) ? text : [text || '']).map(cleanPageText);
        return { text: pages.join('\n\n').trim(), pages, numPages: totalPages || pages.length };
    } finally {
        await pdf.destroy?.().catch?.(() => {});
    }
};
