import mongoose from 'mongoose';

/** A student reporting a problem with an exam prep question, for the content reviewers. */
const prepReportSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    track: { type: String, required: true },
    questionId: { type: String, required: true },
    reason: { type: String, enum: ['wrong_answer', 'unclear', 'translation', 'other'], required: true },
    note: { type: String, default: '', maxlength: 500 },
    language: { type: String, enum: ['en', 'am'], default: 'en' },
    status: { type: String, enum: ['open', 'fixed', 'dismissed'], default: 'open' },
}, { timestamps: true });

prepReportSchema.index({ track: 1, questionId: 1, status: 1 });

export default mongoose.model('PrepReport', prepReportSchema);
