import mongoose from 'mongoose';

/**
 * One spaced-repetition review. `before` is the card's scheduling state before the review
 * (from ts-fsrs), which lets the review be undone.
 */
const reviewLogSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deckId: { type: mongoose.Schema.Types.ObjectId, ref: 'Flashcard', required: true },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
    cardId: { type: mongoose.Schema.Types.ObjectId, required: true },
    rating: { type: Number, min: 1, max: 4, required: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    beforeState: { type: Number, default: 0 },
    afterState: { type: Number, default: 0 },
    scheduledDays: Number,
    reviewedAt: { type: Date, default: Date.now },
    day: { type: String, required: true }, // YYYY-MM-DD in the user's time zone
    durationMs: Number,
    clientId: String, // idempotency key from the client
}, { timestamps: false });

reviewLogSchema.index({ userId: 1, reviewedAt: -1 });
reviewLogSchema.index({ userId: 1, day: 1 });
reviewLogSchema.index({ cardId: 1, reviewedAt: -1 });
reviewLogSchema.index(
    { userId: 1, clientId: 1 },
    { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
);

const ReviewLog = mongoose.model('ReviewLog', reviewLogSchema);

export default ReviewLog;
