import mongoose from 'mongoose';

// Text available in English and Amharic
const bilingual = (type) => ({ en: type, am: type });

const cardSchema = new mongoose.Schema({
    question: String,
    answer: String,
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
}, { _id: false });

const questionSchema = new mongoose.Schema({
    question: String,
    options: [String],
    correctAnswer: String,
    explanation: String,
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
}, { _id: false });

/**
 * A ready-made study topic in the public library (built by scripts/library/build.mjs from
 * openly licensed sources and loaded by scripts/library/seed.mjs).
 */
const libraryItemSchema = new mongoose.Schema({
    slug: { type: String, required: true, unique: true },
    audience: { type: String, enum: ['high-school', 'university', 'general'], required: true },
    subject: bilingual(String),
    title: bilingual(String),
    summary: bilingual(String),
    notes: bilingual(String),
    cards: bilingual([cardSchema]),
    quiz: bilingual([questionSchema]),
    sourceText: { type: String, required: true },
    source: {
        title: String,
        url: String,
        revisionId: Number,
        publisher: String,
        license: String,
        licenseUrl: String,
    },
    estimatedMinutes: { type: Number, default: 10 },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
}, { timestamps: true });

libraryItemSchema.index({ published: 1, audience: 1, order: 1 });

const LibraryItem = mongoose.model('LibraryItem', libraryItemSchema);

export default LibraryItem;
