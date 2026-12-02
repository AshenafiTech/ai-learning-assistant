import mongoose from "mongoose";

const documentSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    title: {
        type: String,
        required: [true, 'Please provide a title for the document'],
        trim: true,
    },
    fileName: {
        type: String,
        required: [true, 'Please provide a file name'],
    },
    filePath: {
        type: String,
        required: [true, 'Please provide a file path'],
    },
    fileDiskPath: {
        type: String,
    },
    fileSize: {
        type: Number,
        required: true
    },
    extractedText: {
        type: String,
        default: '',
    },
    chunks: [{
        content: {
            type: String,
            required: true,
        },
        pageNumber: {
            type: Number,
            default: 0
        },
        chunkIndex: {
            type: Number,
            required: true
        }
    }],
    // Number of pages in the PDF (citations link to pages)
    pageCount: {
        type: Number,
        default: 0,
    },
    uploadDate: {
        type: Date,
        default: Date.now,
    },
    lastAccessed: {
        type: Date,
        default: Date.now
    },
    status: {
        type: String,
        enum: ['processing', 'ready', 'failed'],
        default: 'processing'
    },
    // Where the document came from: an uploaded PDF or a topic added from the library
    sourceType: {
        type: String,
        enum: ['pdf', 'library'],
        default: 'pdf',
    },
    libraryItemId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'LibraryItem',
        default: null,
    },
}, {
    timestamps: true,
});

// Index for faster queries
documentSchema.index({ userId: 1, uploadDate: -1 });
// A library topic can be added to a user's documents only once
documentSchema.index(
    { userId: 1, libraryItemId: 1 },
    { unique: true, partialFilterExpression: { libraryItemId: { $type: 'objectId' } } }
);

const Document = mongoose.model('Document', documentSchema);

export default Document;