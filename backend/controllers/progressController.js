import Document from '../models/Document.js';
import Flashcard from '../models/Flashcard.js';
import Quiz from '../models/Quiz.js';

// @desc    Get user learning stats for dashboard
// @route   GET /api/progress/dashboard
// @access  Private
export const getDashboard = async (req, res, next) => {
    try {
        const userId = req.user.id;

        // Get counts
        const totalDocuments = await Document.countDocuments({ userId });
        const totalFlashcardSets = await Flashcard.countDocuments({ userId });
        const totalQuizzes = await Quiz.countDocuments({ userId });
        const completedQuizzes = await Quiz.countDocuments({ userId, completedAt: {$ne: null} });

        // Get flashcard statistics
        const flashcardStats = await Flashcard.find({ userId });
        let totalFlashcards = 0;
        let reviewedFlashcards = 0;
        let starredFlashcards = 0;

        flashcardStats.forEach(set => {
            totalFlashcards += set.cards.length;
            reviewedFlashcards += set.cards.filter(card => card.reviewCount > 0).length;
            starredFlashcards += set.cards.filter(card => card.isStarred).length;
        });

        // Get quiz statistics
        const quizzes = await Quiz.find({ userId, completedAt: {$ne: null} });
        const averageScore = quizzes.length > 0
            ? Math.round(quizzes.reduce((sum, quiz) => sum + quiz.score, 0) / quizzes.length)
            : 0;

        // Recent activities
        const recentDocuments = await Document.find({ userId })
            .sort({ updatedAt: -1 })
            .limit(5)
            .select('title fileName lastAccessed status');

        const recentQuizzes = await Quiz.find({ userId })
            .sort({ completedAt: -1 })
            .limit(5)
            .populate('documentId', 'title')
            .select('title score totalQuestions completedAt createdAt updatedAt');

        // Study streak: consecutive days (UTC) with any study activity, ending today or yesterday
        const activityDocs = await Document.find({ userId }).select('uploadDate lastAccessed');
        const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
        const activeDays = new Set();
        activityDocs.forEach(doc => {
            if (doc.uploadDate) activeDays.add(dayKey(doc.uploadDate));
            if (doc.lastAccessed) activeDays.add(dayKey(doc.lastAccessed));
        });
        quizzes.forEach(quiz => quiz.completedAt && activeDays.add(dayKey(quiz.completedAt)));
        flashcardStats.forEach(set => set.cards.forEach(card => {
            if (card.lastReviewed) activeDays.add(dayKey(card.lastReviewed));
        }));

        let studyStreak = 0;
        const cursor = new Date();
        if (!activeDays.has(dayKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 1);
        while (activeDays.has(dayKey(cursor))) {
            studyStreak += 1;
            cursor.setUTCDate(cursor.getUTCDate() - 1);
        }

        res.status(200).json({
            success: true,
            data: {
                overview: {
                    totalDocuments,
                    totalFlashcardSets,
                    totalFlashcards,
                    reviewedFlashcards,
                    starredFlashcards,
                    averageScore,
                    studyStreak,
                    totalQuizzes,
                    completedQuizzes,
                },
                recentActivities: {
                    documents: recentDocuments,
                    quizzes: recentQuizzes,
                }
            }
        });
    } catch (error) {
        next(error);
    }   
};
