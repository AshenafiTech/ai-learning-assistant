import mongoose from 'mongoose';

/**
 * One try at a quiz. Practice attempts grade each answer as it's given; exam attempts grade on
 * submit. An in-progress attempt is saved as the student answers, so a refresh resumes it.
 */
const answerSchema = new mongoose.Schema({
    questionIndex: { type: Number, required: true },
    response: { type: String, default: '', maxlength: 2000 },
    // null until graded
    grade: { type: String, enum: ['correct', 'partial', 'incorrect', null], default: null },
    points: { type: Number, default: 0 },
    feedback: { type: String, default: '' },
    // 'ai' for short answers graded by the model, 'auto' for the offline fallback
    gradedBy: { type: String, enum: ['exact', 'ai', 'auto', null], default: null },
    answeredAt: { type: Date, default: Date.now },
    // "Explain my mistake", saved so asking again costs nothing
    aiExplanation: {
        type: {
            _id: false,
            text: String,
            sources: [{ _id: false, id: String, chunkIndex: Number, page: Number, quote: String }],
        },
        default: undefined,
    },
}, { _id: false });

const quizAttemptSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
    mode: { type: String, enum: ['practice', 'exam'], default: 'exam' },
    status: { type: String, enum: ['in_progress', 'completed'], default: 'in_progress' },
    timeLimitSec: { type: Number, default: null },
    answers: { type: [answerSchema], default: [] },
    totalQuestions: { type: Number, required: true },
    points: { type: Number, default: 0 },
    score: { type: Number, default: null }, // percent, once completed
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
}, {
    timestamps: true,
});

quizAttemptSchema.index({ userId: 1, quizId: 1, completedAt: -1 });
quizAttemptSchema.index({ userId: 1, documentId: 1 });
// At most one unfinished attempt per quiz (it is resumed rather than duplicated)
quizAttemptSchema.index(
    { userId: 1, quizId: 1 },
    { unique: true, partialFilterExpression: { status: 'in_progress' }, name: 'one_in_progress_attempt' }
);

const QuizAttempt = mongoose.model('QuizAttempt', quizAttemptSchema);

export default QuizAttempt;
