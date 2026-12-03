import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { answerFor, mergeAnswer } from "./quizUtils";

/*
 * The student's answers while taking a quiz, kept outside React (read with useSyncExternalStore).
 *
 * - `local`: what the student entered in this tab, by question index. The screen shows it instead
 *   of the server's copy, so typing is never overwritten by a save coming back.
 * - `confirmed`: the last local value the server accepted. An answer is pending while they differ.
 * - Pending answers are mirrored to sessionStorage, so a refresh (or a failed save) loses nothing.
 *
 * Exam: answers save as they're given (typing is debounced); failed saves retry with backoff.
 * Practice: `check` sends the answer, which the server grades and locks.
 */

const SAVE_DELAY_MS = 1200;
const MAX_RETRY_DELAY_MS = 30 * 1000;

const storageKey = (attemptId) => `gobez:quiz-drafts:${attemptId}`;

const readStored = (attemptId) => {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(attemptId)) || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
};

export const clearStoredDrafts = (attemptId) => {
  try {
    sessionStorage.removeItem(storageKey(attemptId));
  } catch {
    // Storage unavailable (private mode): nothing was stored
  }
};

/** Errors worth retrying on their own: offline, server trouble, rate limits. */
const isTransient = (error) => !error?.status || error.status >= 500 || error.status === 429 || error.status === 408;

export const createAnswerStore = ({ attempt, queryClient }) => {
  const attemptId = attempt._id;
  const exam = attempt.mode === "exam";
  const key = queryKeys.quizAttempt(attemptId);

  // Restore answers a refresh interrupted, unless the server already has them (or graded them)
  const restored = {};
  for (const [index, value] of Object.entries(readStored(attemptId))) {
    const i = Number(index);
    const answer = answerFor(attempt, i);
    if (typeof value !== "string" || !attempt.questions[i] || answer?.grade) continue;
    if (value.trim() === (answer?.response || "")) continue;
    restored[i] = value;
  }

  let state = { local: restored, confirmed: {}, status: {}, checking: null, checkError: null };
  const listeners = new Set();
  const debounce = new Map();
  const retryTimers = new Map();
  const retryCounts = new Map();
  const inflight = new Map();
  const again = new Set();
  let onTimeUp = null;
  let disposed = false;

  const isPending = (i) => state.local[i] !== undefined && state.local[i] !== state.confirmed[i];

  /*
   * Send an answer after cancelling any fetch of the attempt that is still in flight: on a slow
   * connection, an older copy of the attempt arriving after the graded answer would overwrite it
   * (the feedback would vanish and the question would look unanswered).
   */
  const sendAnswer = async (i, value) => {
    await queryClient.cancelQueries({ queryKey: key });
    return quizService.answerQuestion(attemptId, i, value);
  };

  const persist = () => {
    const graded = (i) => Boolean(answerFor(queryClient.getQueryData(key), Number(i))?.grade);
    const pending = Object.fromEntries(
      Object.keys(state.local)
        .filter((i) => isPending(i) && !graded(i))
        .map((i) => [i, state.local[i]])
    );
    try {
      if (Object.keys(pending).length) sessionStorage.setItem(storageKey(attemptId), JSON.stringify(pending));
      else sessionStorage.removeItem(storageKey(attemptId));
    } catch {
      // Storage unavailable: answers stay in memory only
    }
  };

  const set = (patch) => {
    if (disposed) return;
    state = { ...state, ...patch };
    persist();
    listeners.forEach((listener) => listener());
  };

  const setStatus = (i, value) => set({ status: { ...state.status, [i]: value } });

  const clearTimer = (timers, i) => {
    clearTimeout(timers.get(i));
    timers.delete(i);
  };

  const scheduleRetry = (i) => {
    const count = (retryCounts.get(i) || 0) + 1;
    retryCounts.set(i, count);
    clearTimer(retryTimers, i);
    retryTimers.set(i, setTimeout(() => save(i), Math.min(MAX_RETRY_DELAY_MS, 2000 * 2 ** (count - 1))));
  };

  /** Exam: send the current local value of question `i` (one request per question at a time). */
  function save(i) {
    clearTimer(debounce, i);
    clearTimer(retryTimers, i);
    if (disposed || !exam || !isPending(i)) return inflight.get(i) || Promise.resolve();
    if (inflight.has(i)) {
      again.add(i); // the newer value goes out when this request finishes
      return inflight.get(i);
    }
    const value = state.local[i];
    setStatus(i, { state: "saving" });
    const request = sendAnswer(i, value)
      .then((result) => {
        queryClient.setQueryData(key, (old) => mergeAnswer(old, result));
        retryCounts.delete(i);
        set({ confirmed: { ...state.confirmed, [i]: value }, status: { ...state.status, [i]: { state: "saved" } } });
      })
      .catch((error) => {
        if (error?.status === 409) {
          setStatus(i, { state: "error", message: error.message });
          onTimeUp?.();
          return;
        }
        setStatus(i, { state: "error", message: error?.message });
        if (isTransient(error)) scheduleRetry(i);
      })
      .finally(() => {
        inflight.delete(i);
        if (again.delete(i)) save(i);
      });
    inflight.set(i, request);
    return request;
  }

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    isPending,

    /** Record what the student entered (not sent yet). */
    setLocal: (i, value) => set({ local: { ...state.local, [i]: value } }),

    /** Exam typing: save after a pause. */
    saveSoon: (i) => {
      clearTimer(debounce, i);
      debounce.set(i, setTimeout(() => save(i), SAVE_DELAY_MS));
    },

    save,

    /** Save every pending answer now; resolves to how many are still unsaved. */
    flush: async () => {
      for (let round = 0; round < 3; round += 1) {
        const pending = Object.keys(state.local).map(Number).filter(isPending);
        if (!pending.length && !inflight.size) break;
        await Promise.all([...pending.map(save), ...inflight.values()]);
      }
      return Object.keys(state.local).map(Number).filter(isPending).length;
    },

    /** Retry failed saves right away (the "Retry" button, or the connection coming back). */
    retryAll: () => {
      for (const i of Object.keys(state.local).map(Number).filter(isPending)) save(i);
    },

    /** Practice: grade question `i` with the student's answer; resolves to the result or null. */
    check: async (i) => {
      const value = (state.local[i] ?? "").trim();
      if (disposed || !value || state.checking != null) return null;
      set({ checking: i, checkError: null });
      try {
        const result = await sendAnswer(i, value);
        // The local value stays (it's what was sent) so nothing flickers before the cache update renders
        queryClient.setQueryData(key, (old) => mergeAnswer(old, result));
        set({ checking: null });
        return result;
      } catch (error) {
        // Already answered (another tab?): show the server's copy
        if (error?.status === 409) queryClient.invalidateQueries({ queryKey: key });
        set({ checking: null, checkError: { index: i, message: error?.message } });
        return null;
      }
    },

    setOnTimeUp: (callback) => {
      onTimeUp = callback;
    },

    /** Leaving the page: send exam answers still waiting for their debounce, stop retry timers. */
    detach: () => {
      if (exam) for (const i of [...debounce.keys()]) save(i);
      for (const timer of retryTimers.values()) clearTimeout(timer);
      retryTimers.clear();
    },

    /** After submitting: stop everything and forget the drafts. */
    dispose: () => {
      for (const timer of [...debounce.values(), ...retryTimers.values()]) clearTimeout(timer);
      debounce.clear();
      retryTimers.clear();
      disposed = true;
      clearStoredDrafts(attemptId);
    },
  };
};
