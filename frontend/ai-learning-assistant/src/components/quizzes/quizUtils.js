import i18n from "../../i18n";

export const QUESTION_TYPES = ["mcq", "truefalse", "short"];
export const DIFFICULTIES = ["mixed", "easy", "medium", "hard"];
export const QUESTION_COUNTS = [5, 10, 15, 20];
export const TIMER_MINUTES = [0, 5, 10, 20, 30];

/** The one-tap quiz: no AI grading needed, so it never spends chat messages. */
export const QUICK_QUIZ = { numQuestions: 10, types: ["mcq", "truefalse"], difficulty: "mixed", focus: "all" };

/** Scores that earn the "Gobez!" moment. */
export const GOBEZ_SCORE = 70;

export const scoreTone = (score) => (score >= GOBEZ_SCORE ? "success" : score >= 40 ? "warning" : "danger");
export const SCORE_TEXT = { success: "text-success", warning: "text-warning", danger: "text-danger" };
export const GRADE_TONE = { correct: "success", partial: "warning", incorrect: "danger" };

export const quizIdOf = (quiz) => quiz?._id || quiz?.id;

export const questionCountOf = (quiz) => quiz?.totalQuestions || quiz?.questions?.length || 0;

/** Question types in a quiz, in a stable order (older quizzes have no settings: multiple choice). */
export const quizTypesOf = (quiz) => {
  const types = quiz?.settings?.types?.length
    ? quiz.settings.types
    : (quiz?.questions || []).map((q) => q.type || "mcq");
  const set = new Set(types.length ? types : ["mcq"]);
  return QUESTION_TYPES.filter((type) => set.has(type));
};

/** The populated source document ({ _id, title }) of a quiz from a list, or null. */
export const quizDocumentOf = (quiz) =>
  quiz?.documentId && typeof quiz.documentId === "object" ? quiz.documentId : null;

/** The source document's id, populated or not. */
export const quizDocumentIdOf = (quiz) => quizDocumentOf(quiz)?._id || (quiz?.documentId ? String(quiz.documentId) : null);

const locale = () => (i18n.language === "am" ? "am-ET" : "en-US");

/** Points with at most one decimal ("7.5"). */
export const formatPoints = (points) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(points || 0);

/** Elapsed time as "1 hr 4 min", "4 min 12 sec" or "35 sec". */
export const formatDuration = (ms) => {
  if (ms == null || !Number.isFinite(ms)) return "";
  const total = Math.max(0, Math.round(ms / 1000));
  const unit = (value, name) =>
    new Intl.NumberFormat(locale(), { style: "unit", unit: name, unitDisplay: "short" }).format(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return [unit(hours, "hour"), minutes ? unit(minutes, "minute") : null].filter(Boolean).join(" ");
  if (minutes) return [unit(minutes, "minute"), seconds ? unit(seconds, "second") : null].filter(Boolean).join(" ");
  return unit(seconds, "second");
};

/** A countdown clock: "9:05" or "1:02:03". */
export const formatClock = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

/** The answer a student gave to a question, or undefined. */
export const answerFor = (attempt, index) => attempt?.answers?.find((a) => a.questionIndex === index);

export const isGraded = (answer) => Boolean(answer?.grade);

/** Put a server answer (and anything the server revealed about the question) into an attempt view. */
export const mergeAnswer = (attempt, result) => {
  if (!attempt || !result) return attempt;
  const { questionIndex, correctAnswer, explanation, page, ...answer } = result;
  const existing = answerFor(attempt, questionIndex);
  const merged = { aiExplanation: null, ...existing, ...answer, questionIndex };
  const answers = existing
    ? attempt.answers.map((a) => (a.questionIndex === questionIndex ? merged : a))
    : [...attempt.answers, merged].sort((a, b) => a.questionIndex - b.questionIndex);
  const questions =
    correctAnswer !== undefined
      ? attempt.questions.map((q) => (q.index === questionIndex ? { ...q, correctAnswer, explanation, page } : q))
      : attempt.questions;
  return { ...attempt, answers, questions };
};

/** Link to a page of the source PDF. */
export const documentPageLink = (documentId, page) => `/documents/${documentId}?tab=content&page=${page}`;

/** Attempts submitted in this tab, so their results page celebrates once (not on later visits). */
export const justSubmitted = new Set();
