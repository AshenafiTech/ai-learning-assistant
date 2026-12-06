import mongoose from 'mongoose';

const quizSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    documentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Document',
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    questions: [{
        // mcq: 4 options; truefalse: 2 options (in the quiz's language); short: typed answer
        type: {
            type: String,
            enum: ['mcq', 'truefalse', 'short'],
            default: 'mcq'
        },
        question: {
            type: String,
            required: true
        },
        options: {
            type: [String],
            default: [],
            validate: {
                validator: function (options) {
                    const expected = { mcq: 4, truefalse: 2, short: 0 }[this.type || 'mcq'];
                    return options.length === expected;
                },
                message: 'Wrong number of options for this question type',
            },
        },
        // The correct option, or for short answers a model answer used for grading
        correctAnswer: {
            type: String,
            required: true
        },
        explanation: {
            type: String,
            default: ''
        },
        difficulty: {
            type: String,
            enum: ['easy', 'medium', 'hard'],
            default: 'medium'
        },
        // PDF page the question is based on (null for documents without pages)
        page: {
            type: Number,
            default: null
        },
        // Exam prep questions: a picture the app draws (e.g. a road sign), and where the question
        // sits in the track (unit/skill) so mastery can be tracked; prepId is its id in the bank
        image: { type: String, default: undefined },
        unit: { type: String, default: undefined },
        skill: { type: String, default: undefined },
        prepId: { type: String, default: undefined },
    }],
    // Exam prep quizzes (practice sessions and mock exams) belong to a track, not to a document list
    prep: {
        type: {
            _id: false,
            track: { type: String, required: true },
            kind: { type: String, enum: ['practice', 'mock'], required: true },
            unit: { type: String, default: null },
        },
        default: undefined,
    },
    // How the quiz was generated
    settings: {
        difficulty: { type: String, enum: ['mixed', 'easy', 'medium', 'hard'], default: 'mixed' },
        types: { type: [String], default: undefined },
        topic: { type: String, default: '' },
        focus: { type: String, enum: ['all', 'weak'], default: 'all' },
    },
    // Attempts (QuizAttempt); score/completedAt/userAnswers mirror the latest completed attempt
    attemptCount: {
        type: Number,
        default: 0
    },
    bestScore: {
        type: Number,
        default: null
    },
    userAnswers: [{
        questionIndex: {
            type: Number,
            required: true
        },
        selectedAnswer: {
            type: String,
            default: '' // empty when the question was left unanswered
        },
        isCorrect: {
            type: Boolean,
            required: true
        },
        answeredAt: {
            type: Date,
            default: Date.now
        }
    }],
    score: {
        type: Number,
        default: 0
    },
    totalQuestions: {
        type: Number,
        default: 0
    },
    completedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true,
});

// Index for faster queries
quizSchema.index({ userId: 1, documentId: 1 });
quizSchema.index({ userId: 1, 'prep.track': 1 }, { partialFilterExpression: { 'prep.track': { $type: 'string' } } });

const Quiz = mongoose.model('Quiz', quizSchema);

export default Quiz;
