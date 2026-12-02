import mongoose from 'mongoose';

/**
 * Saved AI output for a document (summary now; study guide, mind map and audio later), one per
 * (document, type, language) so reopening it costs no AI quota.
 */
const studyAssetSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true },
    type: { type: String, enum: ['summary'], required: true },
    language: { type: String, enum: ['en', 'am'], default: 'en' },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
}, {
    timestamps: true,
});

studyAssetSchema.index({ documentId: 1, type: 1, language: 1 }, { unique: true });
studyAssetSchema.index({ userId: 1 });

const StudyAsset = mongoose.model('StudyAsset', studyAssetSchema);

export default StudyAsset;
