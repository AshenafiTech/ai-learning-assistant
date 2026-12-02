import Usage from '../models/Usage.js';
import { dayKey } from '../utils/day.js';

const intFromEnv = (name, fallback) => {
    const n = parseInt(process.env[name], 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
};

// Per-user daily allowances, by kind of AI work. Sized for Gemini's free tier (~1,000 requests a day
// for the whole app), so a few heavy users can't use up everyone's AI for the day.
export const getLimits = () => ({
    generate: intFromEnv('QUOTA_GENERATE_PER_DAY', 15), // flashcards, quizzes, summaries
    chat: intFromEnv('QUOTA_CHAT_PER_DAY', 50),         // chat messages, concept explanations
    audio: intFromEnv('QUOTA_AUDIO_PER_DAY', 3),        // audio overviews
});

// Cost of each kind in "units" of the shared, app-wide daily AI budget
const GLOBAL_WEIGHTS = { chat: 1, generate: 3, audio: 20 };
// Stops before the free-tier models run out, so students get "come back tomorrow" instead of errors
const getGlobalBudget = () => intFromEnv('AI_GLOBAL_DAILY_BUDGET', 900);

const RETENTION_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Atomically add `amount` to counts[field] for (key, day) unless that would exceed `limit`.
 * @returns {Promise<boolean>} true when the amount was consumed
 */
export const tryConsume = async (key, day, field, amount, limit) => {
    if (amount > limit) return false;
    const path = `counts.${field}`;

    let sawExisting = false;
    for (let attempt = 0; attempt < 4; attempt++) {
        const updated = await Usage.updateOne(
            { key, day, $or: [{ [path]: { $exists: false } }, { [path]: { $lte: limit - amount } }] },
            { $inc: { [path]: amount } }
        );
        if (updated.modifiedCount === 1) return true;

        if (await Usage.exists({ key, day })) {
            // It exists now, but a parallel request may have created it just after our update:
            // try the update once more before concluding that the limit was reached
            if (sawExisting) return false;
            sawExisting = true;
            continue;
        }

        try {
            await Usage.create({
                key,
                day,
                counts: { [field]: amount },
                expiresAt: new Date(Date.now() + RETENTION_MS),
            });
            return true;
        } catch (error) {
            if (error?.code !== 11000) throw error;
            // Another request created the document first: retry the conditional update
        }
    }
    return false;
};

const release = (key, day, field, amount) =>
    Usage.updateOne({ key, day }, { $inc: { [`counts.${field}`]: -amount } })
        .catch(err => console.error('Failed to refund usage:', err.message));

const quotaError = (res, statusCode, message, extra = {}) =>
    res.status(statusCode).json({ success: false, error: message, message, statusCode, ...extra });

/**
 * Charge one unit of `kind` against the user's daily allowance and the global AI budget.
 * @returns {Promise<{ ok: true, refund: () => void } | { ok: false, statusCode: number, message: string, extra?: object }>}
 */
export const chargeQuota = async (user, kind) => {
    const limit = getLimits()[kind];
    const userKey = `u:${user._id}`;
    const userDay = dayKey(user.timezone);

    if (!(await tryConsume(userKey, userDay, kind, 1, limit))) {
        return {
            ok: false,
            statusCode: 429,
            message: `You've reached today's limit of ${limit} ${kind === 'chat' ? 'AI messages' : 'AI generations'}. It resets at midnight.`,
            extra: { quota: { kind, limit, remaining: 0 } },
        };
    }

    const globalDay = dayKey('UTC');
    const weight = GLOBAL_WEIGHTS[kind] ?? 1;
    if (!(await tryConsume('global', globalDay, 'units', weight, getGlobalBudget()))) {
        await release(userKey, userDay, kind, 1);
        return { ok: false, statusCode: 503, message: 'Gobez has reached its AI capacity for today. Please try again tomorrow.' };
    }

    let refunded = false;
    const refund = () => {
        if (refunded) return;
        refunded = true;
        release(userKey, userDay, kind, 1);
        release('global', globalDay, 'units', weight);
    };
    return { ok: true, refund };
};

/**
 * Middleware: charge one unit of `kind` before the handler runs.
 * Refunds automatically when the request ends in an error (status >= 400); streaming handlers call
 * `req.refundQuota()` themselves when the answer fails after the 200 status was already sent.
 * Must run after `protect`.
 */
export const requireQuota = (kind) => async (req, res, next) => {
    try {
        const charge = await chargeQuota(req.user, kind);
        if (!charge.ok) return quotaError(res, charge.statusCode, charge.message, charge.extra);
        req.refundQuota = charge.refund;
        res.on('finish', () => {
            if (res.statusCode >= 400) req.refundQuota();
        });
        next();
    } catch (error) {
        next(error);
    }
};

// @desc Today's AI usage for the current user
// @route GET /api/usage
// @access Private
export const getUsage = async (req, res, next) => {
    try {
        const day = dayKey(req.user.timezone);
        const doc = await Usage.findOne({ key: `u:${req.user._id}`, day }).lean();
        const limits = getLimits();
        const kinds = {};
        for (const [kind, limit] of Object.entries(limits)) {
            const used = Math.max(0, doc?.counts?.[kind] || 0);
            kinds[kind] = { used, limit, remaining: Math.max(0, limit - used) };
        }
        res.status(200).json({ success: true, data: { day, timezone: req.user.timezone || 'UTC', kinds } });
    } catch (error) {
        next(error);
    }
};
