import LibraryItem from '../models/LibraryItem.js';
import Document from '../models/Document.js';
import Flashcard from '../models/Flashcard.js';
import Quiz from '../models/Quiz.js';
import { chunkText } from '../utils/textChunker.js';
import { httpError } from '../utils/httpError.js';

const AUDIENCES = ['high-school', 'university', 'general'];
const QUIZ_WORD = { en: 'Quiz', am: 'ፈተና' };
const CARDS_WORD = { en: 'Flashcards', am: 'ፍላሽ ካርዶች' };

const languageOf = (value) => (value === 'am' ? 'am' : 'en');
const pick = (field, lang) => field?.[lang] || field?.en || '';

// Library content is the same for everyone; let Vercel's CDN cache it briefly
const setPublicCache = (res) =>
    res.set('Cache-Control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400');

const publicSource = (source = {}) => ({
    title: source.title,
    url: source.url,
    publisher: source.publisher,
    license: source.license,
    licenseUrl: source.licenseUrl,
});

// @desc List library topics (public). Query: lang, audience, subject, q
// @route GET /api/library
export const listLibrary = async (req, res, next) => {
    try {
        const lang = languageOf(req.query.lang);
        const match = { published: true };
        if (AUDIENCES.includes(req.query.audience)) match.audience = req.query.audience;

        const items = await LibraryItem.aggregate([
            { $match: match },
            { $sort: { order: 1 } },
            { $project: {
                slug: 1, audience: 1, subject: 1, title: 1, summary: 1, estimatedMinutes: 1, source: 1,
                cardCount: { $size: { $ifNull: ['$cards.en', []] } },
                questionCount: { $size: { $ifNull: ['$quiz.en', []] } },
            } },
        ]);

        const subject = String(req.query.subject || '').toLowerCase();
        const q = String(req.query.q || '').trim().toLowerCase();

        const data = items
            .map(item => ({
                slug: item.slug,
                audience: item.audience,
                subject: pick(item.subject, lang),
                subjectKey: item.subject?.en,
                title: pick(item.title, lang),
                summary: pick(item.summary, lang),
                estimatedMinutes: item.estimatedMinutes,
                cardCount: item.cardCount,
                questionCount: item.questionCount,
                source: publicSource(item.source),
            }))
            .filter(item => !subject || item.subjectKey?.toLowerCase() === subject || item.subject.toLowerCase() === subject)
            .filter(item => !q || [item.title, item.subject, item.summary].some(text => text.toLowerCase().includes(q)));

        setPublicCache(res);
        res.status(200).json({ success: true, count: data.length, data });
    } catch (error) {
        next(error);
    }
};

// @desc One library topic with its study notes (public). Query: lang
// @route GET /api/library/:slug
export const getLibraryItem = async (req, res, next) => {
    try {
        const lang = languageOf(req.query.lang);
        const item = await LibraryItem.findOne({ slug: req.params.slug, published: true })
            .select('-sourceText')
            .lean();
        if (!item) throw httpError(404, 'Topic not found');

        setPublicCache(res);
        res.status(200).json({
            success: true,
            data: {
                slug: item.slug,
                audience: item.audience,
                subject: pick(item.subject, lang),
                title: pick(item.title, lang),
                summary: pick(item.summary, lang),
                notes: pick(item.notes, lang),
                estimatedMinutes: item.estimatedMinutes,
                cardCount: item.cards?.en?.length || 0,
                questionCount: item.quiz?.en?.length || 0,
                sampleCards: (item.cards?.[lang]?.length ? item.cards[lang] : item.cards?.en || []).slice(0, 3),
                source: publicSource(item.source),
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc Add a library topic to the user's documents, with a ready flashcard deck and quiz.
//       Idempotent; uses no AI allowance.
// @route POST /api/library/:slug/add
// @access Private
export const addLibraryItem = async (req, res, next) => {
    try {
        const item = await LibraryItem.findOne({ slug: req.params.slug, published: true }).lean();
        if (!item) throw httpError(404, 'Topic not found');

        const userId = req.user._id;
        const existing = await Document.findOne({ userId, libraryItemId: item._id }).select('_id').lean();
        if (existing) {
            return res.status(200).json({ success: true, data: { documentId: existing._id, created: false } });
        }

        const lang = languageOf(req.user.language);
        const title = pick(item.title, lang);

        let document;
        try {
            document = await Document.create({
                userId,
                title,
                fileName: `${item.slug}.md`,
                filePath: `library:${item.slug}`,
                fileSize: Buffer.byteLength(item.sourceText),
                extractedText: item.sourceText,
                chunks: chunkText(item.sourceText, 500, 50),
                status: 'ready',
                sourceType: 'library',
                libraryItemId: item._id,
            });
        } catch (error) {
            if (error?.code !== 11000) throw error;
            // A parallel request added it first
            const added = await Document.findOne({ userId, libraryItemId: item._id }).select('_id').lean();
            return res.status(200).json({ success: true, data: { documentId: added._id, created: false } });
        }

        const cards = item.cards?.[lang]?.length ? item.cards[lang] : item.cards?.en || [];
        const questions = item.quiz?.[lang]?.length ? item.quiz[lang] : item.quiz?.en || [];

        await Promise.all([
            cards.length && Flashcard.create({
                userId,
                documentId: document._id,
                title: `${title} — ${CARDS_WORD[lang]}`,
                cards: cards.map(c => ({ question: c.question, answer: c.answer, difficulty: c.difficulty, reviewCount: 0, isStarred: false })),
            }),
            questions.length && Quiz.create({
                userId,
                documentId: document._id,
                title: `${title} — ${QUIZ_WORD[lang]}`,
                questions,
                totalQuestions: questions.length,
                userAnswers: [],
                score: 0,
            }),
        ]);

        res.status(201).json({ success: true, data: { documentId: document._id, created: true } });
    } catch (error) {
        next(error);
    }
};

/** Notes and attribution for a library-based document, in the user's language. */
export const libraryNotesFor = async (libraryItemId, language) => {
    const item = await LibraryItem.findById(libraryItemId).select('notes source slug').lean();
    if (!item) return null;
    return { slug: item.slug, notes: pick(item.notes, languageOf(language)), source: publicSource(item.source) };
};
