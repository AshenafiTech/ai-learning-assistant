import { DefaultScheduler, Rating } from 'ts-fsrs';
import Flashcard from '../models/Flashcard.js';
import ReviewLog from '../models/ReviewLog.js';
import { dayKey } from './day.js';
import { httpError } from './httpError.js';

export { Rating };

/** New cards a user is introduced to per day (across all decks). */
export const NEW_CARDS_PER_DAY = () => parseInt(process.env.NEW_CARDS_PER_DAY, 10) || 20;

let schedulerPromise;
/** Shared FSRS scheduler (FSRS-7, 90% target retention, light interval fuzz). */
export const getScheduler = () =>
    (schedulerPromise ??= DefaultScheduler({ desiredRetention: 0.9, enableFuzz: true, maximumInterval: 3650 }));

const SRS_FIELDS = ['stability', 'stabilityFast', 'difficulty', 'dueAt', 'lastReviewAt', 'state',
    'scheduleStatus', 'reps', 'lapses', 'scheduledDays', 'learningStep'];

const pickSrs = (card) => Object.fromEntries(SRS_FIELDS.map((key) => [key, card[key]]));

/** True when the card has never been reviewed. */
export const isNew = (card) => !card.srs?.dueAt || card.srs.state === 0;

/** The card's state as a ts-fsrs card (new cards get a fresh state). */
export const toFsrsCard = (scheduler, card, now) => {
    if (isNew(card)) return { ...scheduler.newCard({ now }), cardId: String(card._id) };
    const srs = card.srs.toObject ? card.srs.toObject() : card.srs;
    return {
        ...srs,
        cardId: String(card._id),
        dueAt: new Date(srs.dueAt),
        lastReviewAt: srs.lastReviewAt ? new Date(srs.lastReviewAt) : null,
    };
};

/** Milliseconds until the card would be due again for each rating (for button labels). */
export const previewIntervals = (scheduler, card, now) => {
    const intervals = {};
    for (const result of scheduler.preview({ card: toFsrsCard(scheduler, card, now), now })) {
        intervals[result.grade] = new Date(result.card.dueAt).getTime() - now.getTime();
    }
    return intervals;
};

/** Find a user's card and its deck by card id. */
export const findCard = async (userId, cardId) => {
    if (!/^[0-9a-fA-F]{24}$/.test(String(cardId))) throw httpError(400, 'Invalid card id');
    const deck = await Flashcard.findOne({ userId, 'cards._id': cardId });
    const card = deck?.cards.id(cardId);
    if (!card) throw httpError(404, 'Card not found');
    return { deck, card };
};

/**
 * Record a review: schedule the card with FSRS, save it, and log the review.
 * Idempotent when `clientId` is given (a retried request returns the original result).
 */
export const applyReview = async ({ user, cardId, rating, durationMs, clientId }) => {
    if (![Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].includes(rating)) {
        throw httpError(400, 'Rating must be 1 (Again), 2 (Hard), 3 (Good) or 4 (Easy)');
    }

    if (clientId) {
        const existing = await ReviewLog.findOne({ userId: user._id, clientId }).lean();
        if (existing) {
            const { card } = await findCard(user._id, existing.cardId);
            return { log: existing, card, replayed: true };
        }
    }

    const { deck, card } = await findCard(user._id, cardId);
    const scheduler = await getScheduler();
    const now = new Date();
    const before = toFsrsCard(scheduler, card, now);
    const { card: after } = scheduler.review({ card: before, grade: rating, now });

    card.srs = pickSrs(after);
    card.reviewCount = (card.reviewCount || 0) + 1;
    card.lastReviewed = now;
    await deck.save();

    let log;
    try {
        log = await ReviewLog.create({
            userId: user._id,
            deckId: deck._id,
            documentId: deck.documentId,
            cardId: card._id,
            rating,
            before: isNew({ srs: before }) ? null : pickSrs(before),
            beforeState: before.state,
            afterState: after.state,
            scheduledDays: after.scheduledDays,
            reviewedAt: now,
            day: dayKey(user.timezone, now),
            durationMs: Number.isFinite(durationMs) ? Math.min(Math.max(0, durationMs), 10 * 60 * 1000) : undefined,
            clientId: clientId || undefined,
        });
    } catch (error) {
        if (error?.code !== 11000) throw error;
        // A parallel retry with the same clientId won the race: return its result
        log = await ReviewLog.findOne({ userId: user._id, clientId }).lean();
    }
    return { log, card, replayed: false };
};

/** Undo a review: restore the card's previous scheduling state and remove the log. */
export const undoReview = async ({ user, logId }) => {
    if (!/^[0-9a-fA-F]{24}$/.test(String(logId))) throw httpError(400, 'Invalid review id');
    const log = await ReviewLog.findOne({ _id: logId, userId: user._id });
    if (!log) throw httpError(404, 'Review not found');

    const latest = await ReviewLog.findOne({ userId: user._id, cardId: log.cardId }).sort({ reviewedAt: -1 }).select('_id').lean();
    if (String(latest._id) !== String(log._id)) throw httpError(409, 'Only the most recent review of a card can be undone');

    const { deck, card } = await findCard(user._id, log.cardId);
    card.srs = log.before ? { ...log.before } : undefined;
    card.reviewCount = Math.max(0, (card.reviewCount || 1) - 1);
    const previous = await ReviewLog.findOne({ userId: user._id, cardId: log.cardId, _id: { $ne: log._id } })
        .sort({ reviewedAt: -1 }).select('reviewedAt').lean();
    card.lastReviewed = previous?.reviewedAt || null;
    await deck.save();
    await log.deleteOne();
    return { card };
};
