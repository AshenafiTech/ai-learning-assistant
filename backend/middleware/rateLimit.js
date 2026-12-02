import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import RateLimitHit from '../models/RateLimitHit.js';

// Rate-limit store backed by MongoDB so limits hold across serverless instances
class MongoStore {
    localKeys = false;

    constructor(prefix) {
        this.prefix = prefix;
    }

    init(options) {
        this.windowMs = options.windowMs;
    }

    async increment(key) {
        const id = this.prefix + key;
        const now = new Date();
        const current = await RateLimitHit.findOneAndUpdate(
            { key: id, resetAt: { $gt: now } },
            { $inc: { hits: 1 } },
            { new: true }
        ).lean();
        if (current) return { totalHits: current.hits, resetTime: current.resetAt };

        // No active window: start a new one
        const resetAt = new Date(now.getTime() + this.windowMs);
        const fresh = await RateLimitHit.findOneAndUpdate(
            { key: id },
            { $set: { hits: 1, resetAt } },
            { upsert: true, new: true }
        ).lean();
        return { totalHits: fresh.hits, resetTime: fresh.resetAt };
    }

    async decrement(key) {
        await RateLimitHit.updateOne({ key: this.prefix + key }, { $inc: { hits: -1 } });
    }

    async resetKey(key) {
        await RateLimitHit.deleteOne({ key: this.prefix + key });
    }
}

const limiter = ({ name, windowMs, limit, keyGenerator, message, skipSuccessfulRequests = false }) =>
    rateLimit({
        windowMs,
        limit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        store: new MongoStore(`${name}:`),
        keyGenerator,
        skipSuccessfulRequests,
        // Tests can switch limits off per request
        skip: () => process.env.RATE_LIMIT_DISABLED === '1',
        handler: (req, res) => {
            res.status(429).json({ success: false, error: message, message, statusCode: 429 });
        },
    });

const ipKey = (req) => ipKeyGenerator(req.ip || '0.0.0.0');

// Failed logins per IP + email (successful logins don't count)
export const loginLimiter = limiter({
    name: 'login',
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKey(req)}|${String(req.body?.email || '').trim().toLowerCase()}`,
    message: 'Too many failed login attempts. Please wait 15 minutes and try again.',
});

// New accounts per IP
export const registerLimiter = limiter({
    name: 'register',
    windowMs: 60 * 60 * 1000,
    limit: () => parseInt(process.env.REGISTER_LIMIT_PER_HOUR, 10) || 10,
    keyGenerator: ipKey,
    message: 'Too many accounts created from this network. Please try again later.',
});

// Password-sensitive actions per signed-in user
export const passwordLimiter = limiter({
    name: 'password',
    windowMs: 15 * 60 * 1000,
    limit: 5,
    keyGenerator: (req) => (req.user ? `u:${req.user._id}` : ipKey(req)),
    message: 'Too many attempts. Please wait 15 minutes and try again.',
});
