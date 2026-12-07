import mongoose from "mongoose";

const flashcardSchema = new mongoose.Schema({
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
    // Optional name (e.g. a deck made from missed quiz questions); unnamed decks show their date
    title: {
        type: String,
        trim: true,
        maxlength: 200,
    },
    // Where the deck came from, when it was made from a quiz
    sourceQuizId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Quiz',
        default: null,
    },
    cards: [
        {
            question: { type: String, required: true },
            answer: { type: String, required: true },
            // A picture the app draws with the question (exam prep road signs), by name
            image: { type: String, default: undefined },
            difficulty: {
                type: String,
                enum: ['easy', 'medium', 'hard'],
                default: 'medium',
            },
            lastReviewed: {
                type: Date,
                default: null,
            },
            reviewCount: {
                type: Number,
                default: 0,
            },
            isStarred: {
                type: Boolean,
                default: false,
            },
            // Spaced-repetition (FSRS) memory state; absent until the card's first review
            srs: {
                type: new mongoose.Schema({
                    stability: Number,
                    stabilityFast: Number,
                    difficulty: Number,
                    dueAt: Date,
                    lastReviewAt: Date,
                    state: { type: Number, default: 0 }, // 0 new, 1 learning, 2 review, 3 relearning
                    scheduleStatus: String,
                    reps: { type: Number, default: 0 },
                    lapses: { type: Number, default: 0 },
                    scheduledDays: Number,
                    learningStep: Number,
                }, { _id: false }),
                default: undefined,
            },
        },
    ],
}, {
    timestamps: true,
});

flashcardSchema.index({ userId: 1, documentId: 1 });
flashcardSchema.index({ userId: 1, 'cards.srs.dueAt': 1 });

const Flashcard = mongoose.model('Flashcard', flashcardSchema);

export default Flashcard;