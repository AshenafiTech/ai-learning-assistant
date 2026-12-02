import mongoose from 'mongoose';

const chatHistorySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    documentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Document',
        required: true,
    },
    messages: [{
        role: {
            type: String,
            enum: ['user', 'assistant'],
            required: true,
        },
        content: {
            type: String,
            required: true,
        },
        timestamp: {
            type: Date,
            default: Date.now,
        },
        relevantChunks: {
            type: [Number],
            default: [],
        },
        // Client message id (lets a retried or regenerated question replace the earlier attempt)
        messageId: {
            type: String,
            maxlength: 100,
        },
        // Excerpts the answer cites, e.g. [S2] -> page 4 with the supporting sentence
        sources: {
            type: [{
                _id: false,
                id: { type: String, required: true },
                chunkIndex: { type: Number, required: true },
                page: { type: Number, default: null },
                quote: { type: String, default: '' },
            }],
            default: undefined,
        },
    }]
}, {
    timestamps: true,
});

// Index for faster queries
// One conversation per user and document
chatHistorySchema.index({ userId: 1, documentId: 1 }, { unique: true });

const ChatHistory = mongoose.model('ChatHistory', chatHistorySchema);

export default ChatHistory;