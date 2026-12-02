import Quiz from '../models/Quiz.js';

// Remove answers and explanations so they can't be read before the quiz is submitted
const withoutAnswers = (quiz) => ({
    ...quiz,
    questions: (quiz.questions || []).map(({ correctAnswer, explanation, ...question }) => question),
});

// @desc Get all of the user's quizzes (newest first), without answers
// @route GET /api/quizzes
// @access Private
export const getAllQuizzes = async (req, res, next) => {
    try {
        const quizzes = await Quiz.find({ userId: req.user._id })
            .populate('documentId', 'title')
            .sort({ createdAt: -1 })
            .select('-userAnswers')
            .lean();

        res.status(200).json({
            success: true,
            count: quizzes.length,
            data: quizzes.map(withoutAnswers),
        });
    } catch (error) {
        next(error);
    }
};

// @desc Get all quizzes for a document
// @route GET /api/quizzes/:documentId
// @access Private
export const getQuizzes = async (req, res, next) => {
    try {
        const quizzes = await Quiz.find({ 
            userId: req.user.id,
            documentId: req.params.documentId, 
        })
            .populate('documentId', 'title fileName')
            .sort({ createdAt: -1 })
            .lean();

        res.status(200).json({
            success: true,
            count: quizzes.length,
            data: quizzes.map(withoutAnswers),
        });
    } catch (error) {
        next(error);
    }
};

// @desc Get a single quiz by ID
// @route GET /api/quizzes/quiz/:id
// @access Private
export const getQuizById = async (req, res, next) => {
    try {
        const quiz = await Quiz.findOne({ 
            _id: req.params.id,
            userId: req.user.id,
        }).lean();

        if (!quiz) {
            return res.status(404).json({
                success: false,
                error: 'Quiz not found',
                status: 404,
            });
        }

        res.status(200).json({
            success: true,
            // Answers are only revealed through the results endpoint after submission
            data: quiz.completedAt ? quiz : withoutAnswers(quiz),
        });

    } catch (error) {
        next(error);
    }     
};

// @desc Submit quiz answers
// @route POST /api/quizzes/:id/submit
// @access Private
export const submitQuiz = async (req, res, next) => {
    try {
        const { answers } = req.body;

        if (!Array.isArray(answers)) {  
            return res.status(400).json({
                success: false,
                error: 'Answers must be an array',
                status: 400,
            });
        }

        const quiz = await Quiz.findOne({ 
            _id: req.params.id,
            userId: req.user.id,
        });

        if (!quiz) {
            return res.status(404).json({
                success: false,
                error: 'Quiz not found',
                status: 404,
            });
        }

        if (quiz.completedAt) {
            return res.status(400).json({
                success: false,
                error: 'Quiz has already been completed',
                status: 400,
            });
        }

        // Process answers
        let correctCount = 0;
        const userAnswers = [];

        answers.forEach(answer => {
            const { questionIndex, selectedAnswer } = answer;

            if (typeof questionIndex !== 'number') return;
            if (questionIndex < 0 || questionIndex >= quiz.questions.length) return;

            const question = quiz.questions[questionIndex];
            const isCorrect = typeof selectedAnswer === 'string'
                && selectedAnswer.trim() === (question.correctAnswer || '').trim();

            if (isCorrect) correctCount += 1;

            userAnswers.push({
                questionIndex,
                selectedAnswer: selectedAnswer || '',
                isCorrect,
                answeredAt: new Date(),
            });
        });

        // Calculate score
        const total = quiz.totalQuestions || quiz.questions.length;
        const score = total > 0 ? Math.round((correctCount / total) * 100) : 0;

        // Update quiz with results
        quiz.userAnswers = userAnswers;
        quiz.score = score;
        quiz.completedAt = new Date();

        await quiz.save();

        res.status(200).json({
            success: true,
            data: {
                quizId: quiz._id,
                score,
                correctCount,
                totalQuestions: quiz.totalQuestions,
                percentage: score,
                userAnswers,
            },
            message: 'Quiz submitted successfully'
        });

    } catch (error) {
        next(error);
    }     
};

// @desc Get quiz results
// @route GET /api/quizzes/:id/results
// @access Private
export const getQuizResults = async (req, res, next) => {
    try {
        const quiz = await Quiz.findOne({ 
            _id: req.params.id,
            userId: req.user.id,
        }).populate('documentId', 'title');

        if (!quiz) {
            return res.status(404).json({
                success: false,
                error: 'Quiz not found',
                statusCode: 404,
            });
        }

        if (!quiz.completedAt) {
            return res.status(400).json({
                success: false,
                error: 'Quiz has not been completed yet',
                statusCode: 400,
            });
        }

        // Build detailed results
        const detailedResults = quiz.questions.map((question, index) => {
            const userAnswer = quiz.userAnswers.find(ans => ans.questionIndex === index);
            return {
                questionIndex: index,
                question: question.question,
                options: question.options,
                correctAnswer: question.correctAnswer,
                selectedAnswer: userAnswer ? userAnswer.selectedAnswer || null : null,
                isCorrect: userAnswer ? userAnswer.isCorrect : false,
                explanation: question.explanation
            };
        });

        res.status(200).json({
            success: true,
            data: {
                quiz: {
                    id: quiz._id,
                    title: quiz.title,
                    document: quiz.documentId,
                    score: quiz.score,
                    totalQuestions: quiz.totalQuestions,
                    completedAt: quiz.completedAt,
                },
                results: detailedResults
            }
        });

    } catch (error) {
        next(error);
    }     
};

// @desc Delete a quiz
// @route DELETE /api/quizzes/:id
// @access Private
export const deleteQuiz = async (req, res, next) => {
    try {
        const quiz = await Quiz.findOne({ 
            _id: req.params.id,
            userId: req.user.id,
        });

        if (!quiz) {
            return res.status(404).json({
                success: false,
                error: 'Quiz not found',
                statusCode: 404,
            });
        }

        await quiz.deleteOne();

        res.status(200).json({
            success: true,
            message: 'Quiz deleted successfully'
        });

        
    } catch (error) {
        next(error);
    }       
};

