import { tokenize } from './textChunker.js';

// The model cites excerpts as [S1], [S2][S3] or [S1, S4]
const CITATION_GROUP = /\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g;

/** Label context chunks S1..Sn for the prompt. */
export const toSources = (chunks) =>
    chunks.map((chunk, i) => ({
        id: `S${i + 1}`,
        chunkIndex: chunk.chunkIndex,
        page: chunk.pageNumber > 0 ? chunk.pageNumber : null,
        content: chunk.content,
    }));

/** Remove citation markers (for conversation history sent back to the model). */
export const stripCitations = (text = '') => text.replace(CITATION_GROUP, '').replace(/[ \t]+([.,;:!?])/g, '$1');

/** Ids cited in an answer, in first-cited order. */
export const citedIds = (text = '') => {
    const ids = [];
    for (const match of text.matchAll(CITATION_GROUP)) {
        for (const id of match[1].split(/\s*[,;]\s*/)) if (!ids.includes(id)) ids.push(id);
    }
    return ids;
};

// Sentences of a text; Markdown heading lines ("## Light reactions") are skipped
const sentencesOf = (text) =>
    text
        .split(/\n+/)
        .filter((line) => !/^\s*#{1,6}\s/.test(line))
        .join(' ')
        .replace(/[\uE000-\uF8FF]/g, '•') // symbol-font bullets in older extractions
        .replace(/\s+/g, ' ')
        .split(/(?<=[.!?።፧])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

/** The text of the answer that leans on a source: each sentence that cites it. */
const claimsFor = (answer, id) =>
    sentencesOf(answer)
        .filter((sentence) => [...sentence.matchAll(CITATION_GROUP)].some((m) => m[1].split(/\s*[,;]\s*/).includes(id)))
        .join(' ');

/**
 * The sentence(s) of a source that best support the claim citing it.
 * Returns a short verbatim quote from the source text (never invented text).
 */
export const supportingQuote = (sourceText, claim, maxLength = 320) => {
    const sentences = sentencesOf(sourceText);
    if (!sentences.length) return '';
    const claimTerms = new Set(tokenize(stripCitations(claim)));

    let best = 0;
    let bestScore = -1;
    sentences.forEach((sentence, i) => {
        const terms = tokenize(sentence);
        if (!terms.length) return;
        const overlap = terms.filter((t) => claimTerms.has(t)).length;
        const score = overlap / Math.sqrt(terms.length);
        if (score > bestScore) {
            bestScore = score;
            best = i;
        }
    });

    let quote = sentences[best];
    // Very short sentences (headings, fragments) read better with the next sentence
    if (quote.length < 80 && sentences[best + 1]) quote = `${quote} ${sentences[best + 1]}`;
    return quote.length > maxLength ? `${quote.slice(0, maxLength - 1).trimEnd()}…` : quote;
};

/**
 * The sources an answer actually cites, each with a supporting quote, in first-cited order.
 * Unknown ids (the model inventing S9 when there are 4 sources) are dropped.
 */
export const citedSources = (answer, sources) => {
    const byId = new Map(sources.map((s) => [s.id, s]));
    return citedIds(answer)
        .filter((id) => byId.has(id))
        .map((id) => {
            const source = byId.get(id);
            return {
                id,
                chunkIndex: source.chunkIndex,
                page: source.page,
                quote: supportingQuote(source.content, claimsFor(answer, id)),
            };
        });
};

/** What the client may see about a source before the answer is complete. */
export const publicSource = (source) => ({
    id: source.id,
    chunkIndex: source.chunkIndex,
    page: source.page,
    quote: source.content.replace(/\s+/g, ' ').slice(0, 200),
});
