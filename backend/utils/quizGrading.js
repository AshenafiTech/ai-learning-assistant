import { tokenize } from './textChunker.js';

export const POINTS = { correct: 1, partial: 0.5, incorrect: 0 };

const normalize = (text = '') =>
    String(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Multiple choice and true/false: the chosen option must match the correct one. */
export const gradeChoice = (question, response) => {
    const grade = normalize(response) && normalize(response) === normalize(question.correctAnswer) ? 'correct' : 'incorrect';
    return { grade, points: POINTS[grade], feedback: '', gradedBy: 'exact' };
};

/**
 * Offline grading of a short answer by word overlap with the model answer. Used when AI grading is
 * unavailable (quota or outage), so a submission never fails; the student is told it was automatic.
 */
export const autoGradeShort = (question, response) => {
    if (!normalize(response)) return { grade: 'incorrect', points: 0, feedback: '', gradedBy: 'auto' };
    if (normalize(response) === normalize(question.correctAnswer)) return { grade: 'correct', points: 1, feedback: '', gradedBy: 'auto' };

    const reference = new Set(tokenize(question.correctAnswer).filter((t) => !t.startsWith('#')));
    const given = new Set(tokenize(response).filter((t) => !t.startsWith('#')));
    if (!reference.size) return { grade: 'incorrect', points: 0, feedback: '', gradedBy: 'auto' };
    const covered = [...reference].filter((t) => given.has(t)).length / reference.size;
    const grade = covered >= 0.7 ? 'correct' : covered >= 0.4 ? 'partial' : 'incorrect';
    return { grade, points: POINTS[grade], feedback: '', gradedBy: 'auto' };
};

/** Grade an objective question now; short answers need `gradeShort` (AI) or `autoGradeShort`. */
export const isObjective = (question) => question.type !== 'short';
