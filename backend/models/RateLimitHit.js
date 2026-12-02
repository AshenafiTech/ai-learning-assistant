import mongoose from 'mongoose';

// Request counters for rate limiting, shared across all serverless instances.
const rateLimitHitSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true },
    hits: { type: Number, default: 0 },
    resetAt: { type: Date, required: true },
});

rateLimitHitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

const RateLimitHit = mongoose.model('RateLimitHit', rateLimitHitSchema);

export default RateLimitHit;
