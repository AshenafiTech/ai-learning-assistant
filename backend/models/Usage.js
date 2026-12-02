import mongoose from 'mongoose';

// Daily usage counters. `key` is `u:<userId>` for a user or `global` for the whole app.
const usageSchema = new mongoose.Schema({
    key: { type: String, required: true },
    day: { type: String, required: true }, // YYYY-MM-DD in the relevant time zone
    counts: { type: mongoose.Schema.Types.Mixed, default: {} },
    expiresAt: { type: Date, required: true },
}, {
    minimize: false,
});

usageSchema.index({ key: 1, day: 1 }, { unique: true });
usageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Usage = mongoose.model('Usage', usageSchema);

export default Usage;
