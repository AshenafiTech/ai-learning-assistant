/**
 * Split text into word-based chunks with optional overlap, preserving paragraph boundaries.
 * @param {string} text - Full text to chunk
 * @param {number} chunkSize - Target size per chunk (in words)
 * @param {number} overlap - Number of words to overlap between chunks
 * @returns {Array<{content: string, chunkIndex: number, pageNumber: number}>}
 */
export const chunkText = (text, chunkSize = 500, overlap = 50) => {
    if (!text || text.trim().length === 0) {
        return [];
    }

    // Clean text while preserving paragraph structure
    const cleanedText = text
        .replace(/\r\n?/g, '\n')
        .replace(/[^\S\n]+/g, ' ')   // collapse spaces/tabs but keep line breaks
        .replace(/\n /g, '\n')
        .replace(/ \n/g, '\n')
        .trim();

    // Split by paragraphs (single or double newlines)
    const paragraphs = cleanedText.split(/\n+/).filter(p => p.trim().length > 0);

    const chunks = [];
    let currentChunk = [];
    let currentWordCount = 0;
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
        const paragraphWords = paragraph.trim().split(/\s+/);
        const paragraphWordCount = paragraphWords.length;

        // If paragraph itself exceeds chunk size, split it by words
        if (paragraphWordCount > chunkSize) {
            if (currentWordCount > 0) { 
                chunks.push({
                    content: currentChunk.join('\n\n'),
                    chunkIndex: chunkIndex++,
                    pageNumber: 0,
                });
                currentChunk = [];
                currentWordCount = 0;
            }

            // Split large paragraph into word-based chunks
            for (let i = 0; i < paragraphWords.length; i += (chunkSize - overlap)) {
                const chunkWords = paragraphWords.slice(i, i + chunkSize);
                chunks.push({
                    content: chunkWords.join(' '),
                    chunkIndex: chunkIndex++,
                    pageNumber: 0,
                });

                if (i + chunkSize >= paragraphWords.length) break;
            }
            continue;
        }

        // If adding this paragraph exceeds chunk size, finalize current chunk
        if (currentWordCount + paragraphWordCount > chunkSize && currentChunk.length > 0) {
            chunks.push({
                content: currentChunk.join('\n\n'),
                chunkIndex: chunkIndex++,
                pageNumber: 0,
            });

            // Create overlap from previous chunk
            const prevChunkText = currentChunk.join(' ');
            const prevChunkWords = prevChunkText.split(/\s+/);
            const overlapWords = prevChunkWords.slice(-Math.min(overlap, prevChunkWords.length));
            const overlapText = overlapWords.join(' ');

            currentChunk = [overlapText, paragraph.trim()];
            currentWordCount = overlapWords.length + paragraphWordCount;
        } else {
            // Add paragraph to current chunk
            currentChunk.push(paragraph.trim());
            currentWordCount += paragraphWordCount;
        }
    }

    // Add the last chunk
    if (currentChunk.length > 0) {
        chunks.push({
            content: currentChunk.join('\n\n'),
            chunkIndex: chunkIndex,
            pageNumber: 0,
        });
    }

    // Fallback: If no chunks were created, split by words
    if (chunks.length === 0 && cleanedText.length > 0) {
        const allWords = cleanedText.split(/\s+/);
        for (let i = 0; i < allWords.length; i += (chunkSize - overlap)) {
            const chunkWords = allWords.slice(i, i + chunkSize);
            chunks.push({
                content: chunkWords.join(' '),
                chunkIndex: chunkIndex++,
                pageNumber: 0,
            });

            if (i + chunkSize >= allWords.length) break;
        }
    }

    return chunks;
};


/**
 * Chunk a PDF page by page, so every chunk belongs to exactly one page (for page citations).
 * @param {string[]} pages - Text of each page, in order
 * @returns {Array<{content: string, chunkIndex: number, pageNumber: number}>}
 */
export const chunkPages = (pages, chunkSize = 400, overlap = 40) => {
    const chunks = [];
    pages.forEach((pageText, i) => {
        for (const chunk of chunkText(pageText, chunkSize, overlap)) {
            chunks.push({ content: chunk.content, chunkIndex: chunks.length, pageNumber: i + 1 });
        }
    });
    return chunks;
};

// ---------------------------------------------------------------------------------------------
// Retrieval: BM25 over Unicode word tokens. Amharic (Ge'ez script) attaches prefixes and suffixes
// to words (በሴል, ሴሎች), so Ethiopic words also contribute character bigrams for partial matches.

const STOP_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'up',
    'about', 'into', 'over', 'after', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
    'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'i', 'you',
    'he', 'she', 'it', 'we', 'they', 'them', 'their', 'this', 'that', 'these', 'those', 'what', 'which', 'who',
    'how', 'why', 'when', 'where', 'me', 'my', 'your', 'its', 'as', 'if', 'than', 'then', 'so', 'not', 'no',
    'explain', 'tell', 'please', 'describe', 'give', 'show',
]);

const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;

// Amharic function words (question words, pronouns, prepositions, "is/are", "explain/tell me")
const AMHARIC_STOP_WORDS = new Set([
    'ውስጥ', 'ምን', 'ምንድን', 'ምንድነው', 'ነው', 'ናቸው', 'ነበር', 'ነበሩ', 'እና', 'ላይ', 'ጋር', 'ስለ', 'ይህ', 'ይህን', 'ያ', 'ያን',
    'እነዚህ', 'እነዚያ', 'እንዴት', 'ለምን', 'የት', 'ማን', 'መቼ', 'አለ', 'አሉ', 'ወደ', 'ግን', 'ወይም', 'ደግሞ', 'እንደ', 'ሁሉ', 'ሁሉም',
    'በጣም', 'አንድ', 'እኔ', 'አንተ', 'አንቺ', 'እሱ', 'እሷ', 'እኛ', 'እነሱ', 'እርስዎ', 'ንገረኝ', 'አስረዳ', 'አስረዳኝ', 'አብራራ', 'ግለጽ',
    'የሚለው', 'ማለት', 'ምንም', 'ብቻ', 'ደግሞም', 'እንጂ', 'ሲሆን',
]);
// Single-letter prepositional prefixes: በ (in/by), ለ (for), ከ (from), የ (of)
const AMHARIC_PREFIXES = ['በ', 'ለ', 'ከ', 'የ'];

const stem = (word) => {
    if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
    if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
    if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2);
    if (word.length > 4 && /(ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
    return word;
};

/** Search terms for a text: stemmed words, plus character bigrams of Ethiopic words. */
export const tokenize = (text = '') => {
    const terms = [];
    for (const raw of text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []) {
        if (ETHIOPIC.test(raw)) {
            if (AMHARIC_STOP_WORDS.has(raw)) continue;
            terms.push(raw);
            // "በሴል" (in a cell) also counts as the word "ሴል"
            if (raw.length > 2 && AMHARIC_PREFIXES.includes(raw[0]) && !AMHARIC_STOP_WORDS.has(raw.slice(1))) {
                terms.push(raw.slice(1));
            }
            for (let i = 0; i + 1 < raw.length; i++) terms.push(`#${raw.slice(i, i + 2)}`);
        } else if (raw.length > 1 && !STOP_WORDS.has(raw)) {
            terms.push(stem(raw));
        }
    }
    return terms;
};

const plainChunk = (chunk) => ({
    content: chunk.content,
    chunkIndex: chunk.chunkIndex,
    pageNumber: chunk.pageNumber || 0,
});

/**
 * Rank chunks against a query with BM25.
 * @returns {Array<{chunk: object, score: number}>} best first; only chunks that match
 */
export const rankChunks = (chunks, query, { k1 = 1.2, b = 0.75 } = {}) => {
    const queryTerms = [...new Set(tokenize(query))];
    if (!chunks?.length || !queryTerms.length) return [];

    const docs = chunks.map((chunk) => {
        const counts = new Map();
        const terms = tokenize(chunk.content);
        for (const term of terms) counts.set(term, (counts.get(term) || 0) + 1);
        return { chunk, counts, length: terms.length || 1 };
    });
    const avgLength = docs.reduce((sum, d) => sum + d.length, 0) / docs.length;
    const idf = new Map(queryTerms.map((term) => {
        const df = docs.filter((d) => d.counts.has(term)).length;
        return [term, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))];
    }));

    return docs
        .map(({ chunk, counts, length }) => {
            let score = 0;
            for (const term of queryTerms) {
                const tf = counts.get(term) || 0;
                if (!tf) continue;
                // Bigrams only help partial Amharic matches, so they count for less than whole words
                const weight = term.startsWith('#') ? 0.35 : 1;
                score += weight * idf.get(term) * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * length / avgLength));
            }
            return { chunk, score };
        })
        .filter((r) => r.score > 0)
        .sort((x, y) => y.score - x.score || x.chunk.chunkIndex - y.chunk.chunkIndex);
};

/**
 * Find the chunks most relevant to a query (falls back to the start of the document).
 * @returns {Array<{content: string, chunkIndex: number, pageNumber: number}>}
 */
export const findRelevantChunks = (chunks, query, maxChunks = 3) => {
    if (!chunks?.length || !query) return [];
    const ranked = rankChunks(chunks, query).slice(0, maxChunks).map((r) => plainChunk(r.chunk));
    return ranked.length ? ranked : chunks.slice(0, maxChunks).map(plainChunk);
};

/**
 * Choose the document text to send to the model for a question. Short documents are sent whole
 * (best answers); longer ones send the best-matching chunks up to a character budget, in reading order.
 * @returns {Array<{content: string, chunkIndex: number, pageNumber: number}>}
 */
/**
 * Choose the document text to send to the model for a question, in reading order:
 * - short documents are sent whole (best answers, still fast);
 * - otherwise the best keyword matches, up to a character budget (keeps answers fast: a 45k-character
 *   context takes ~10s to answer on Flash Lite versus ~1.5s for 15k);
 * - when nothing matches (typically a question in another language than the document, e.g. Amharic
 *   about English notes), as much of the document as fits `wholeDocumentChars`.
 * @returns {Array<{content: string, chunkIndex: number, pageNumber: number}>}
 */
export const selectContext = (chunks, query, {
    shortDocumentChars = 16000,
    budgetChars = 16000,
    wholeDocumentChars = 48000,
    maxChunks = 16,
} = {}) => {
    if (!chunks?.length) return [];
    const total = chunks.reduce((sum, c) => sum + c.content.length, 0);
    if (total <= shortDocumentChars) return chunks.map(plainChunk);

    const ranked = rankChunks(chunks, query);
    const [pool, budget, limit] = ranked.length
        ? [ranked.map((r) => r.chunk), budgetChars, maxChunks]
        : [chunks, wholeDocumentChars, Infinity];

    const picked = [];
    let used = 0;
    for (const chunk of pool) {
        if (picked.length >= limit) break;
        if (used + chunk.content.length > budget && picked.length) continue;
        picked.push(chunk);
        used += chunk.content.length;
    }
    return picked.sort((x, y) => x.chunkIndex - y.chunkIndex).map(plainChunk);
};
