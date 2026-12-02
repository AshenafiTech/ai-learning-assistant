// Checking typed answers in Learn mode. Forgiving about case, punctuation, spacing, filler
// words and small typos; strict about numbers (1945 is not 1946). Works for Ge'ez/Amharic too:
// letters and marks of every script are kept, Ethiopic punctuation (። ፣ ፤ …) is stripped.

const APOSTROPHES = /['’ʼ`´]/gu;
const NOT_WORD = /[^\p{L}\p{M}\p{N}\s]+/gu;
const HAS_DIGIT = /\p{N}/u;

// Function words that don't carry the meaning of an answer. Negations ("not", "no", "never",
// "without") and words of direction or order ("over", "before") are deliberately not here.
const STOP_WORDS = new Set([
  ..."a an the and or of to in on at by for from with as into onto is are was were be been being am".split(" "),
  ..."it its this that these those which who whom whose what when where why how".split(" "),
  ..."do does did has have had can could may might will would shall should must".split(" "),
  ..."he she they them their his her him we our us you your i me my there than then so also such".split(" "),
  // Amharic: and, or, is, are, was, were
  "እና", "ወይም", "ነው", "ናቸው", "ነበር", "ነበሩ",
]);

/** Lowercase, NFKC, punctuation removed, single spaces. */
export const normalizeAnswer = (text) =>
  String(text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(APOSTROPHES, "")
    .replace(NOT_WORD, " ")
    .replace(/\s+/g, " ")
    .trim();

const tokensOf = (normalized) => (normalized ? normalized.split(" ") : []);
const compact = (normalized) => normalized.replace(/ /g, "");

/** The meaningful words of an answer (all of them when it is only function words). */
const significant = (tokens) => {
  const kept = tokens.filter((token) => !STOP_WORDS.has(token));
  return kept.length ? kept : tokens;
};

/**
 * Optimal-string-alignment edit distance (a swap of two neighbours counts as one edit), by code
 * point. Stops early and returns `max + 1` once the distance is known to exceed `max`.
 */
export const editDistance = (a, b, max = Infinity) => {
  const s = Array.from(a);
  const t = Array.from(b);
  if (Math.abs(s.length - t.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        value = Math.min(value, prev2[j - 2] + 1);
      }
      row.push(value);
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[t.length];
};

/** Typos allowed in a whole short answer, by its length (letters, spaces removed). */
const allowedEdits = (length) => {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  if (length <= 16) return 2;
  if (length <= 30) return 3;
  return 0; // longer answers are compared word by word instead
};

/** Two words match when equal, or within a typo for longer words. Numbers must be exact. */
const wordsMatch = (a, b) => {
  if (a === b) return true;
  if (HAS_DIGIT.test(a) || HAS_DIGIT.test(b)) return false;
  const shorter = Math.min(Array.from(a).length, Array.from(b).length);
  if (shorter >= 8) return editDistance(a, b, 2) <= 2;
  if (shorter >= 4) return editDistance(a, b, 1) <= 1;
  return false;
};

/** Every number in the card's answer must appear in the student's answer, and no others. */
const sameNumbers = (given, target) => {
  const numbers = (tokens) => new Set(tokens.filter((token) => HAS_DIGIT.test(token)));
  const a = numbers(given);
  const b = numbers(target);
  return a.size === b.size && [...b].every((n) => a.has(n));
};

const TOKEN_RECALL = 0.8; // share of the answer's meaningful words the student must give
const TOKEN_PRECISION = 0.6; // share of the student's meaningful words that must be in the answer

/**
 * Compare a typed answer with the card's answer.
 * Returns { correct, exact }: `exact` means the two read the same once normalized, so there is
 * nothing to compare; `correct && !exact` means it was accepted despite differences.
 */
export const checkAnswer = (input, expected) => {
  const given = normalizeAnswer(input);
  const target = normalizeAnswer(expected);
  if (!given) return { correct: false, exact: false };
  // An answer made only of symbols ("+", "∞") can only be compared as typed
  if (!target) {
    const same = String(input).trim() === String(expected).trim();
    return { correct: same, exact: same };
  }
  if (given === target || compact(given) === compact(target)) return { correct: true, exact: true };

  const givenTokens = tokensOf(given);
  const targetTokens = tokensOf(target);
  if (!sameNumbers(givenTokens, targetTokens)) return { correct: false, exact: false };

  // Short answers: a few typos are fine
  const targetCompact = compact(target);
  const allowed = allowedEdits(Array.from(targetCompact).length);
  if (allowed > 0 && editDistance(compact(given), targetCompact, allowed) <= allowed) {
    return { correct: true, exact: false };
  }

  // Longer answers: enough of the answer's meaningful words, without much else
  const targetWords = significant(targetTokens);
  const givenWords = significant(givenTokens);
  const used = new Set();
  for (const word of targetWords) {
    const index = givenWords.findIndex((candidate, i) => !used.has(i) && wordsMatch(candidate, word));
    if (index >= 0) used.add(index);
  }
  const recall = used.size / targetWords.length;
  const precision = givenWords.length ? used.size / givenWords.length : 0;
  return { correct: recall >= TOKEN_RECALL && precision >= TOKEN_PRECISION, exact: false };
};
