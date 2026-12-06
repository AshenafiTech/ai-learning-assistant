import Document from '../models/Document.js';
import Flashcard from '../models/Flashcard.js';
import Quiz from '../models/Quiz.js';
import { computeStreak, isValidTimezone } from '../utils/day.js';
import ReviewLog from '../models/ReviewLog.js';
import { computeReviewStats } from './reviewController.js';

// Exam prep quizzes have their own track page (they still count towards the study streak)
const NOT_PREP = { 'prep.track': { $exists: false } };

// Distinct activity days (YYYY-MM-DD in the user's time zone) for a date field, newest first
const activityDays = (Model, userId, field, timezone, unwind) => Model.aggregate([
    { $match: { userId } },
    ...(unwind ? [{ $unwind: `$${unwind}` }] : []),
    { $match: { [field]: { $ne: null, $gte: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000) } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: `$${field}`, timezone } } } },
]);

// @desc    Get user learning stats for dashboard
// @route   GET /api/progress/dashboard
// @access  Private
export const getDashboard = async (req, res, next) => {
    try {
        const userId = req.user._id;
        const timezone = isValidTimezone(req.user.timezone) ? req.user.timezone : 'UTC';

        const [
            totalDocuments,
            totalFlashcardSets,
            totalQuizzes,
            completedQuizzes,
            [cardStats = {}],
            [quizStats = {}],
            recentDocuments,
            recentQuizzes,
            ...dayGroups
        ] = await Promise.all([
            Document.countDocuments({ userId, sourceType: { $ne: 'prep' } }),
            Flashcard.countDocuments({ userId }),
            Quiz.countDocuments({ userId, ...NOT_PREP }),
            Quiz.countDocuments({ userId, ...NOT_PREP, completedAt: { $ne: null } }),
            Flashcard.aggregate([
                { $match: { userId } },
                { $project: {
                    total: { $size: '$cards' },
                    reviewed: { $size: { $filter: { input: '$cards', cond: { $gt: ['$$this.reviewCount', 0] } } } },
                    starred: { $size: { $filter: { input: '$cards', cond: { $eq: ['$$this.isStarred', true] } } } },
                } },
                { $group: { _id: null, total: { $sum: '$total' }, reviewed: { $sum: '$reviewed' }, starred: { $sum: '$starred' } } },
            ]),
            Quiz.aggregate([
                { $match: { userId, ...NOT_PREP, completedAt: { $ne: null } } },
                { $group: { _id: null, averageScore: { $avg: '$score' } } },
            ]),
            Document.find({ userId, sourceType: { $ne: 'prep' } })
                .sort({ updatedAt: -1 })
                .limit(5)
                .select('title fileName lastAccessed status')
                .lean(),
            Quiz.find({ userId, ...NOT_PREP })
                .sort({ completedAt: -1, createdAt: -1 })
                .limit(5)
                .populate('documentId', 'title')
                .select('title score totalQuestions completedAt createdAt updatedAt documentId')
                .lean(),
            activityDays(Document, userId, 'uploadDate', timezone),
            activityDays(Document, userId, 'lastAccessed', timezone),
            activityDays(Quiz, userId, 'completedAt', timezone),
            activityDays(Flashcard, userId, 'cards.lastReviewed', timezone, 'cards'),
            activityDays(ReviewLog, userId, 'reviewedAt', timezone),
        ]);
        const review = await computeReviewStats(req.user);

        const days = dayGroups.flat().map(d => d._id);

        res.status(200).json({
            success: true,
            data: {
                overview: {
                    totalDocuments,
                    totalFlashcardSets,
                    totalFlashcards: cardStats.total || 0,
                    reviewedFlashcards: cardStats.reviewed || 0,
                    starredFlashcards: cardStats.starred || 0,
                    averageScore: Math.round(quizStats.averageScore || 0),
                    studyStreak: computeStreak(days, timezone),
                    totalQuizzes,
                    completedQuizzes,
                },
                review,
                recentActivities: {
                    documents: recentDocuments,
                    quizzes: recentQuizzes,
                },
            },
        });
    } catch (error) {
        next(error);
    }
};
