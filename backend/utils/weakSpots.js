import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import Flashcard from '../models/Flashcard.js';

const MAX_PER_SOURCE = 10;

/**
 * What a student struggles with in a document: questions missed in recent quiz attempts and
 * flashcards they keep forgetting (FSRS lapses or relearning). Used to aim new quizzes at them.
 * @returns {Promise<string[]>} short descriptions, most relevant first
 */
export const weakSpotsFor = async (userId, documentId) => {
    const attempts = await QuizAttempt.find({ userId, documentId, status: 'completed' })
        .sort({ completedAt: -1 })
        .limit(10)
        .select('quizId answers.questionIndex answers.grade')
        .lean();
    const quizzes = await Quiz.find({ _id: { $in: [...new Set(attempts.map((a) => String(a.quizId)))] }, userId })
        .select('questions.question questions.correctAnswer')
        .lean();
    const quizById = new Map(quizzes.map((q) => [String(q._id), q]));

    const missed = [];
    for (const attempt of attempts) {
        const quiz = quizById.get(String(attempt.quizId));
        for (const answer of attempt.answers) {
            const question = quiz?.questions[answer.questionIndex];
            if (!question || answer.grade === 'correct') continue;
            const text = `${question.question} (answer: ${question.correctAnswer})`;
            if (!missed.includes(text)) missed.push(text);
        }
    }

    const decks = await Flashcard.find({ userId, documentId }).select('cards.question cards.answer cards.srs').lean();
    const forgotten = decks
        .flatMap((deck) => deck.cards)
        .filter((card) => (card.srs?.lapses || 0) > 0 || card.srs?.state === 3)
        .sort((a, b) => (b.srs?.lapses || 0) - (a.srs?.lapses || 0))
        .map((card) => `${card.question} (answer: ${card.answer})`);

    return [...missed.slice(0, MAX_PER_SOURCE), ...forgotten.slice(0, MAX_PER_SOURCE)];
};
