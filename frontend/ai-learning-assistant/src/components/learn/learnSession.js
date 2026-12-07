// Learn mode session logic (pure functions; randomness only happens in buildItems/shuffle,
// which callers run in event handlers, never during render).
//
// A session works in rounds of up to ROUND_SIZE cards. Each card goes through two stages:
// "recognize" (multiple choice) then "recall" (type it). Passing a stage queues the next stage
// later in the round; a miss puts the same question back at the end of the round. A card is
// "learned" when it passes recall, and a round ends when all of its cards are learned.

import { normalizeAnswer } from "./answerCheck";
import { isNewCard } from "../flashcards/deckStats";

export const ROUND_SIZE = 7;
export const ADVANCE_MS = 900; // a right answer moves on by itself after this long
const DISTRACTORS = 3; // + the right answer = 4 options

export const FILTERS = ["all", "starred", "new"];

/** Cards of a deck that match a Learn filter. */
export const filterCards = (cards = [], filter) => {
  const usable = cards.filter((card) => card?._id && card.question?.trim() && card.answer?.trim());
  if (filter === "starred") return usable.filter((card) => card.isStarred);
  if (filter === "new") return usable.filter(isNewCard);
  return usable;
};

/** A shuffled copy (Fisher–Yates). */
export const shuffle = (list) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * Up to three wrong options for `target`, taken from `pool` (the other cards' answers):
 * distinct from the answer and each other, and close to it in length where possible.
 * Returns null when the deck doesn't have enough different answers.
 */
export const pickDistractors = (target, pool) => {
  const seen = new Set([normalizeAnswer(target)]);
  const candidates = [];
  for (const text of pool) {
    const key = normalizeAnswer(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    candidates.push(text.trim());
  }
  if (candidates.length < DISTRACTORS) return null;
  const length = target.trim().length + 1;
  const closeness = (text) => Math.abs(Math.log((text.length + 1) / length));
  // The closest lengths make a shortlist; picking randomly from it varies the options between sessions
  const shortlist = shuffle(candidates)
    .sort((a, b) => closeness(a) - closeness(b))
    .slice(0, DISTRACTORS * 2);
  return shuffle(shortlist).slice(0, DISTRACTORS);
};

/**
 * One Learn item per card. `reverse` shows the answer and asks for the question.
 * Distractors come from the whole deck, so "starred only" still gets multiple choice.
 */
export const buildItems = (cards, deckCards, reverse) => {
  const field = reverse ? "question" : "answer";
  const pool = deckCards.map((card) => card[field]).filter((text) => text?.trim());
  return shuffle(cards).map((card) => {
    const target = card[field].trim();
    const distractors = pickDistractors(target, pool);
    return {
      id: card._id,
      prompt: (reverse ? card.answer : card.question).trim(),
      // A picture belongs to the question side (exam prep road signs)
      image: reverse ? null : card.image || null,
      target,
      options: distractors ? shuffle([target, ...distractors]) : null,
      stage: distractors ? "recognize" : "recall",
      misses: 0,
      timeMs: 0,
    };
  });
};

const beginRound = (session) => {
  const roundIds = session.order.slice(session.nextIndex, session.nextIndex + ROUND_SIZE);
  return {
    ...session,
    status: "learning",
    round: session.round + 1,
    roundIds,
    nextIndex: session.nextIndex + roundIds.length,
    queue: roundIds.map((id) => ({ id, stage: session.items[id].stage })),
  };
};

/** A new session over `items` (already shuffled by buildItems). */
export const startSession = (items, now) =>
  beginRound({
    items: Object.fromEntries(items.map((item) => [item.id, item])),
    order: items.map((item) => item.id),
    nextIndex: 0,
    round: 0,
    roundIds: [],
    queue: [],
    step: 0, // increments on every answer; keys the question UI
    startedAt: now,
    finishedAt: null,
  });

/** The question being asked now: { item, stage } or null. */
export const currentStep = (session) => {
  const step = session?.queue[0];
  return step ? { item: session.items[step.id], stage: step.stage } : null;
};

/**
 * Record the answer to the current question. Returns the next session state; `status` becomes
 * "checkpoint" at the end of a round and "done" when every card is learned.
 */
export const answerStep = (session, { correct, elapsedMs = 0, now }) => {
  const [step, ...rest] = session.queue;
  if (!step || session.status !== "learning") return session;
  const item = session.items[step.id];
  const timeMs = item.timeMs + elapsedMs;
  let updated;
  let queue;
  if (correct) {
    const stage = step.stage === "recognize" ? "recall" : "learned";
    updated = { ...item, stage, timeMs };
    queue = stage === "learned" ? rest : [...rest, { id: item.id, stage }];
  } else {
    updated = { ...item, misses: item.misses + 1, timeMs };
    queue = [...rest, step];
  }
  const next = { ...session, items: { ...session.items, [item.id]: updated }, queue, step: session.step + 1 };
  if (queue.length) return next;
  if (next.nextIndex >= next.order.length) return { ...next, status: "done", finishedAt: now };
  return { ...next, status: "checkpoint" };
};

/** Move on from a round checkpoint to the next round. */
export const nextRound = (session) => (session.status === "checkpoint" ? beginRound(session) : session);

const STAGE_POINTS = { recognize: 0, recall: 1, learned: 2 };

/** Progress through the current round: points earned / points needed (MC + typing per card). */
export const roundProgress = (session) => {
  let done = 0;
  let total = 0;
  for (const id of session.roundIds) {
    const item = session.items[id];
    const stages = item.options ? 2 : 1;
    total += stages;
    done += STAGE_POINTS[item.stage] - (2 - stages);
  }
  return { done, total };
};

/** Learned / total cards in the session. */
export const learnedCount = (session) =>
  session.order.reduce((sum, id) => sum + (session.items[id].stage === "learned" ? 1 : 0), 0);

/** End-of-session numbers. */
export const sessionSummary = (session) => {
  const items = session.order.map((id) => session.items[id]);
  const missed = items.filter((item) => item.misses > 0);
  const total = items.length;
  return {
    total,
    learned: items.filter((item) => item.stage === "learned").length,
    missed,
    firstTryRate: total ? (total - missed.length) / total : 0,
    durationMs: Math.max(0, (session.finishedAt || session.startedAt) - session.startedAt),
  };
};

/** The "Gobez!" moment: no misses at all, or at least 5 cards with 80% right on the first try. */
export const isStrongSession = ({ total, missed, firstTryRate }) =>
  total > 0 && (missed.length === 0 || (total >= 5 && firstTryRate >= 0.8));
