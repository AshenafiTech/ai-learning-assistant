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
 * Find relevant chunks based on a simple keyword matching approach.
 * @param {Array<Object>} chunks - Array of chunk objects with `content` property
 * @param {string} query - User query string
 * @param {number} maxChunks - Maximum number of chunks to return
 * @returns {Array<Object>}
 */
export const findRelevantChunks = (chunks, query, maxChunks = 3) => {
    if (!chunks || chunks.length === 0 || !query) {
        return [];
    }

    // Common stop words to exclude 
    const stopWords = new Set([
        'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 
        'with', 'by', 'from', 'up', 'about', 'into', 'over', 'after', 'is', 'are', 
        'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 
        'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 
        'must', 'ought', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'them', 'their', 
        'this', 'that', 'these', 'those'
    ]);

    // Return clean chunk objects without Mongoose metadata
    const firstChunks = () => chunks.slice(0, maxChunks).map(chunk => ({
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber,
        _id: chunk._id,
    }));

    // Extract keywords from query words (strip punctuation so "python?" matches "python")
    const queryWords = [...new Set(query
        .toLowerCase()
        .split(/\s+/)
        .map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
        .filter(w => w.length > 2 && !stopWords.has(w)))];

    if (queryWords.length === 0) {
        return firstChunks();
    }

    const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const scoredChunks = chunks.map((chunk, index) => {
        const content = chunk.content.toLowerCase();
        const contentWords = content.split(/\s+/).length || 1;
        let score = 0;

        // Score each query word
        for (const word of queryWords) {
            const escaped = escapeRegExp(word);
            // Exact word match (higher score)
            const exactMatches = (content.match(new RegExp(`\\b${escaped}\\b`, 'g')) || []).length;
            score += exactMatches * 3;

            // Partial word match (lower score)
            const partialMatches = (content.match(new RegExp(escaped, 'g')) || []).length;
            score += Math.max(0, partialMatches - exactMatches) * 1.5;
        }

        // Bonus Multiple query words found
        const uniqueWordsFound = queryWords.filter(word => 
            content.includes(word)
        ).length;
        if (uniqueWordsFound > 1) {
            score += uniqueWordsFound * 2;
        }

        // Normalize score by content length
        const normalizedScore = score / Math.sqrt(contentWords);

        // Small bonus for earlier chunks
        const positionBonus = 1 - (index / chunks.length) * 0.1;

        // Return clean object without Mongoose metadata
        return {
            content: chunk.content,
            chunkIndex: chunk.chunkIndex,
            pageNumber: chunk.pageNumber,
            _id: chunk._id,
            score: normalizedScore * positionBonus,
            rawScore: score,
            matchWords: uniqueWordsFound,
        };
    });


    const ranked = scoredChunks
        .filter(chunk => chunk.score > 0)
        .sort((a, b) =>
            (b.score - a.score) ||
            (b.matchWords - a.matchWords) ||
            (a.chunkIndex - b.chunkIndex)
        )
        .slice(0, maxChunks);

    // No keyword matched: fall back to the start of the document rather than no context at all
    return ranked.length > 0 ? ranked : firstChunks();
};