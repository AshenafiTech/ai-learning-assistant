import mongoose from 'mongoose';
import Flashcard from '../models/Flashcard.js';
import ReviewLog from '../models/ReviewLog.js';
import { dayKey, isValidTimezone } from '../utils/day.js';
import { httpError } from '../utils/httpError.js';
import {
    applyReview, undoReview, getScheduler, previewIntervals, isNew, NEW_CARDS_PER_DAY,
} from '../utils/srs.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const tzOf = (user) => (isValidTimezone(user.timezone) ? user.timezone : 'UTC');

const loadDecks = (userId, deckId) => {
    const filter = { userId };
    if (deckId) {
        if (!mongoose.isValidObjectId(deckId)) throw httpError(400, 'Invalid deck id');
        filter._id = deckId;
    }
    return Flashcard.find(filter).populate('documentId', 'title').lean();
};

/**
 * Reviews per day in the user's *current* time zone, computed from the review time (so days stay
 * right when the user's time zone changes). @returns {Promise<Map<day, { count, newStarted }>>}
 */
const reviewsByDay = async (user, since) => {
    const rows = await ReviewLog.aggregate([
        { $match: { userId: user._id, reviewedAt: { $gte: since } } },
        {
            $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$reviewedAt', timezone: tzOf(user) } },
                count: { $sum: 1 },
                newStarted: { $sum: { $cond: [{ $eq: ['$beforeState', 0] }, 1, 0] } },
            },
        },
    ]);
    return new Map(rows.map((row) => [row._id, row]));
};

/** New cards the user has already started today (counts against the daily new-card allowance). */
const newStartedToday = async (user) => {
    const now = new Date();
    const byDay = await reviewsByDay(user, new Date(now.getTime() - 2 * DAY_MS));
    return byDay.get(dayKey(tzOf(user), now))?.newStarted || 0;
};

const publicCard = (card, deck, intervals) => ({
    id: card._id,
    deckId: deck._id,
    documentId: deck.documentId?._id || deck.documentId,
    documentTitle: deck.documentId?.title || null,
    question: card.question,
    answer: card.answer,
    ...(card.image ? { image: card.image } : {}),
    difficulty: card.difficulty,
    isStarred: card.isStarred,
    state: isNew(card) ? 0 : card.srs.state,
    dueAt: card.srs?.dueAt || null,
    intervals,
});

// @desc  Cards to review now: due cards (oldest first), then new cards within today's allowance
// @route GET /api/review/queue?deckId=&limit=
export const getQueue = async (req, res, next) => {
    try {
        const user = req.user;
        const now = new Date();
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));
        const decks = await loadDecks(user._id, req.query.deckId);
        if (req.query.deckId && decks.length === 0) throw httpError(404, 'Deck not found');

        const due = [];
        const fresh = [];
        let nextDueAt = null;
        for (const deck of decks) {
            for (const card of deck.cards) {
                if (isNew(card)) fresh.push({ card, deck });
                else if (new Date(card.srs.dueAt) <= now) due.push({ card, deck });
                else if (!nextDueAt || card.srs.dueAt < nextDueAt) nextDueAt = card.srs.dueAt;
            }
        }
        due.sort((a, b) => new Date(a.card.srs.dueAt) - new Date(b.card.srs.dueAt));

        const newAllowance = Math.max(0, NEW_CARDS_PER_DAY() - await newStartedToday(user));
        const newToday = fresh.slice(0, newAllowance);
        const scheduler = await getScheduler();
        const selected = [...due, ...newToday].slice(0, limit);

        res.status(200).json({
            success: true,
            data: {
                cards: selected.map(({ card, deck }) => publicCard(card, deck, previewIntervals(scheduler, card, now))),
                counts: {
                    due: due.length,
                    new: newToday.length,
                    newRemainingAfterToday: Math.max(0, fresh.length - newToday.length),
                },
                nextDueAt,
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc  Rate a card (1 Again, 2 Hard, 3 Good, 4 Easy)
// @route POST /api/review/:cardId   body: { rating, durationMs?, clientId? }
export const rateCard = async (req, res, next) => {
    try {
        const { log, card, replayed } = await applyReview({
            user: req.user,
            cardId: req.params.cardId,
            rating: Number(req.body?.rating),
            durationMs: Number(req.body?.durationMs),
            clientId: typeof req.body?.clientId === 'string' ? req.body.clientId.slice(0, 100) : undefined,
        });
        res.status(replayed ? 200 : 201).json({
            success: true,
            data: {
                reviewId: log._id,
                card: { id: card._id, state: card.srs?.state ?? 0, dueAt: card.srs?.dueAt, scheduledDays: card.srs?.scheduledDays },
                replayed,
            },
        });
    } catch (error) {
        next(error);
    }
};

// @desc  Undo the most recent review of a card
// @route POST /api/review/undo   body: { reviewId }
export const undoLastReview = async (req, res, next) => {
    try {
        const { card } = await undoReview({ user: req.user, logId: req.body?.reviewId });
        res.status(200).json({ success: true, data: { card: { id: card._id, state: card.srs?.state ?? 0, dueAt: card.srs?.dueAt ?? null } } });
    } catch (error) {
        next(error);
    }
};

/** Review statistics for the dashboard and sidebar (also used by the progress endpoint). */
export const computeReviewStats = async (user) => {
    const tz = tzOf(user);
    const now = new Date();
    const today = dayKey(tz, now);
    const decks = await Flashcard.find({ userId: user._id }).select('cards.srs').lean();

    let dueNow = 0;
    let dueToday = 0;
    let newCards = 0;
    const forecast = new Map(Array.from({ length: 7 }, (_, i) => [dayKey(tz, new Date(now.getTime() + i * DAY_MS)), 0]));
    for (const deck of decks) {
        for (const card of deck.cards) {
            if (isNew(card)) { newCards += 1; continue; }
            const due = new Date(card.srs.dueAt);
            if (due <= now) dueNow += 1;
            const key = dayKey(tz, due < now ? now : due);
            if (key === today) dueToday += 1;
            if (forecast.has(key)) forecast.set(key, forecast.get(key) + 1);
        }
    }

    const since = new Date(now.getTime() - 30 * DAY_MS);
    const [byDay, recent] = await Promise.all([
        reviewsByDay(user, new Date(now.getTime() - 400 * DAY_MS)),
        ReviewLog.aggregate([
            { $match: { userId: user._id, reviewedAt: { $gte: since }, beforeState: 2 } },
            { $group: { _id: null, total: { $sum: 1 }, recalled: { $sum: { $cond: [{ $gt: ['$rating', 1] }, 1, 0] } } } },
        ]),
    ]);
    const reviewedToday = byDay.get(today)?.count || 0;
    const newStarted = byDay.get(today)?.newStarted || 0;

    // Consecutive days with reviews, ending today (or yesterday, so the streak survives until tonight)
    const days = new Set(byDay.keys());
    let streak = 0;
    const cursor = new Date(now);
    if (!days.has(dayKey(tz, cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
    while (days.has(dayKey(tz, cursor))) {
        streak += 1;
        cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    const retention = recent[0]?.total ? Math.round((recent[0].recalled / recent[0].total) * 100) : null;
    const newAvailable = Math.min(newCards, Math.max(0, NEW_CARDS_PER_DAY() - newStarted));

    return {
        dueNow,
        dueToday,
        newAvailable,
        toStudyNow: dueNow + newAvailable,
        reviewedToday,
        streak,
        retention,
        forecast: [...forecast].map(([day, count]) => ({ day, count })),
    };
};

// @route GET /api/review/stats
export const getReviewStats = async (req, res, next) => {
    try {
        res.status(200).json({ success: true, data: await computeReviewStats(req.user) });
    } catch (error) {
        next(error);
    }
};
