import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ArrowLeft, Keyboard, Layers } from "lucide-react";
import flashcardService from "../../services/flashcardService";
import reviewService from "../../services/reviewService";
import { queryKeys } from "../../lib/queryClient";
import { celebrate } from "../../lib/celebrate";
import { Button, EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import LearnSetup from "../../components/learn/LearnSetup";
import RecognizeStep from "../../components/learn/RecognizeStep";
import RecallStep from "../../components/learn/RecallStep";
import RoundCheckpoint from "../../components/learn/RoundCheckpoint";
import LearnSummary from "../../components/learn/LearnSummary";
import { LearnProgress } from "../../components/learn/LearnParts";
import { normalizeAnswer } from "../../components/learn/answerCheck";
import { isFromControl, isPlainKey, useKeydown } from "../../components/learn/useKeydown";
import {
  FILTERS,
  answerStep,
  buildItems,
  currentStep,
  filterCards,
  isStrongSession,
  learnedCount,
  nextRound,
  roundProgress,
  sessionSummary,
  startSession,
} from "../../components/learn/learnSession";

const MAX_STEP_MS = 2 * 60 * 1000; // don't count a long pause on one question as study time
const RETRY_DELAYS = [1000, 3000]; // a couple of retries for a review that fails to save

const newClientId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isRetryable = (error) => !error?.status || error.status >= 500 || error.status === 429;

/**
 * Learn mode for one deck (/learn/:deckId): rounds of multiple choice then typed recall until every
 * card is learned. Learned cards are recorded as spaced-repetition reviews (Good if never missed in
 * the session, Again otherwise), in the background.
 */
const LearnPage = () => {
  const { t } = useTranslation("learn");
  const { deckId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const selectDeck = useCallback(
    (body) => (Array.isArray(body?.data) ? body.data.find((set) => set._id === deckId) || null : null),
    [deckId]
  );
  const { data: deck, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.flashcardSets,
    queryFn: flashcardService.getAllFlashcardSets,
    select: selectDeck,
  });

  const [options, setOptions] = useState({ filter: "all", reverse: false });
  const [session, setSession] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  // Right/wrong feedback for screen readers. Repeating the same message ("Correct.") still changes
  // the text (a zero-width space toggles), so it is announced again.
  const announce = useCallback((text) => setAnnouncement((prev) => (prev === text ? `${text}\u200b` : text)), []);
  const shownAt = useRef(0);
  const pending = useRef(new Set()); // review saves in flight
  const unsynced = useRef(false); // reviews saved since the cached queries were last refreshed

  const doc = deck?.documentId && typeof deck.documentId === "object" ? deck.documentId : null;
  const title = doc?.title || t("deletedDocument");

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((key) => [key, filterCards(deck?.cards, key).length])),
    [deck]
  );
  // Fall back to all cards when the chosen filter has none (e.g. every card is studied now)
  const filter = counts[options.filter] ? options.filter : "all";
  // Multiple choice needs 4 different answers in the deck
  const typeOnly = useMemo(() => {
    const field = options.reverse ? "question" : "answer";
    return new Set(filterCards(deck?.cards, "all").map((card) => normalizeAnswer(card[field]))).size < 4;
  }, [deck, options.reverse]);

  // Refresh review counts, decks and the dashboard once the saves in flight have settled
  const syncQueries = useCallback(() => {
    if (!unsynced.current) return;
    unsynced.current = false;
    Promise.allSettled([...pending.current]).then(() => {
      for (const key of [["review"], queryKeys.flashcardSets, queryKeys.dashboard]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    });
  }, [queryClient]);
  useEffect(() => syncQueries, [syncQueries]); // also when leaving mid-session

  /** Save a review in the background, retrying network/server errors. A deleted card is skipped. */
  const recordReview = useCallback(
    (cardId, rating, durationMs) => {
      const clientId = newClientId(); // the same id on retries, so the server counts it once
      const save = async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            await reviewService.rate(cardId, { rating, clientId, durationMs });
            return;
          } catch (err) {
            if (err?.status === 404 || err?.status === 401) return; // card deleted / signed out
            if (attempt >= RETRY_DELAYS.length || !isRetryable(err)) {
              toast.error(t("saveFailed"), { id: "learn-save" });
              return;
            }
            await wait(RETRY_DELAYS[attempt]);
          }
        }
      };
      const promise = save();
      pending.current.add(promise);
      promise.finally(() => pending.current.delete(promise));
      unsynced.current = true;
    },
    [t]
  );

  // Each new question or screen: start timing it (for the review's duration) and show it from
  // the top (on phones the previous answer's feedback may have scrolled the page)
  const screenKey = session ? `${session.status}-${session.round}-${session.step}` : "setup";
  useEffect(() => {
    shownAt.current = Date.now();
    window.scrollTo(0, 0);
  }, [screenKey]);

  const start = () => {
    const cards = filterCards(deck?.cards, filter);
    if (!cards.length) return;
    const items = buildItems(cards, filterCards(deck.cards, "all"), options.reverse);
    setAnnouncement("");
    setSession(startSession(items, Date.now()));
  };

  const commit = (correct) => {
    const current = currentStep(session);
    if (!current) return;
    const now = Date.now();
    const elapsedMs = Math.min(now - shownAt.current, MAX_STEP_MS);
    if (correct && current.stage === "recall") {
      const { item } = current;
      recordReview(item.id, item.misses === 0 ? 3 : 1, item.timeMs + elapsedMs);
    }
    const next = answerStep(session, { correct, elapsedMs, now });
    setSession(next);
    if (next.status === "done") {
      syncQueries();
      if (isStrongSession(sessionSummary(next))) celebrate();
    }
  };

  const exit = () => navigate("/flashcards");

  useKeydown((event) => {
    if (!isPlainKey(event)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      exit();
      return;
    }
    if (event.key !== "Enter" || event.repeat) return;
    // Enter on a focused button or link activates it natively; radios are the exception
    const onRadio = event.target?.matches?.("input[type='radio']");
    if (isFromControl(event) && !onRadio) return;
    if (!session && deck && counts[filter]) {
      event.preventDefault();
      start();
    } else if (session?.status === "checkpoint") {
      event.preventDefault();
      setSession(nextRound(session));
    }
  });

  const announcer = (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </div>
  );

  const backLink = (
    <Link to="/flashcards" className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t("back")}
    </Link>
  );

  // A running session doesn't depend on the deck query any more (it refetches after saves)
  if (session) {
    const step = currentStep(session);
    const total = session.order.length;
    const learned = learnedCount(session);
    let body;
    if (session.status === "done") {
      const summary = sessionSummary(session);
      body = <LearnSummary summary={summary} strong={isStrongSession(summary)} onRestart={() => setSession(null)} />;
    } else if (session.status === "checkpoint") {
      body = (
        <RoundCheckpoint
          round={session.round}
          learned={learned}
          total={total}
          items={session.roundIds.map((id) => session.items[id])}
          onContinue={() => setSession(nextRound(session))}
        />
      );
    } else {
      const { done, total: roundTotal } = roundProgress(session);
      const Step = step.stage === "recognize" ? RecognizeStep : RecallStep;
      body = (
        <>
          <LearnProgress
            title={title}
            round={session.round}
            learned={learned}
            total={total}
            roundDone={done}
            roundTotal={roundTotal}
            onExit={exit}
          />
          <Step
            key={session.step}
            item={step.item}
            reverse={options.reverse}
            onCommit={commit}
            announce={announce}
          />
          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-subtle max-sm:hidden">
            <Keyboard className="size-3.5" aria-hidden="true" />
            {t("keyboardHelp")}
          </p>
        </>
      );
    }
    return (
      <div className="mx-auto max-w-2xl">
        {announcer}
        {session.status !== "learning" && <h1 className="sr-only">{`${t("title")}: ${title}`}</h1>}
        {body}
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="mx-auto max-w-2xl" aria-busy="true" aria-label={t("loading")}>
        <Skeleton className="mb-3 h-4 w-32" />
        <Skeleton className="mb-6 h-8 w-2/3" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="mx-auto max-w-2xl">
        {backLink}
        <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />
      </div>
    );
  }
  if (!deck || !counts.all) {
    const key = deck ? "emptyDeck" : "notFound";
    return (
      <div className="mx-auto max-w-2xl">
        {backLink}
        <EmptyState
          icon={Layers}
          title={t(`${key}.title`)}
          description={t(`${key}.description`)}
          action={
            <Button as={Link} to="/flashcards" variant="secondary">
              {t(`${key}.action`)}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      {announcer}
      <PageHeader back={backLink} title={t("title")} description={title} />
      <LearnSetup
        counts={counts}
        filter={filter}
        reverse={options.reverse}
        typeOnly={typeOnly}
        onChange={(change) => setOptions((prev) => ({ ...prev, ...change }))}
        onStart={start}
      />
    </div>
  );
};

export default LearnPage;
