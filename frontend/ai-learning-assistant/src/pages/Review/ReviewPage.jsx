import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { CheckCircle2, Clock, Keyboard, Library, RotateCcw, Sparkles, Undo2, X } from "lucide-react";
import reviewService from "../../services/reviewService";
import { queryKeys } from "../../lib/queryClient";
import { formatInterval, timeAgo } from "../../lib/format";
import { celebrate } from "../../lib/celebrate";
import { cn } from "../../lib/cn";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Progress, Skeleton } from "../../components/ui";
import { QuestionImage } from "../../components/prep/RoadSign";
import QuestionText from "../../components/quizzes/QuestionText";

const STATE_KEYS = ["new", "learning", "review", "relearning"];
const STATE_TONE = ["info", "warning", "success", "warning"];
const RATING_STYLES = {
  1: "border-danger/40 bg-danger-soft text-danger hover:border-danger",
  2: "border-warning/40 bg-warning-soft text-warning hover:border-warning",
  3: "border-success/40 bg-success-soft text-success hover:border-success",
  4: "border-info/40 bg-info-soft text-info hover:border-info",
};

const newClientId = () =>
  (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Time until `date` as "in 3 hours" (or "now"). */
const relativeDue = (date) => (date ? timeAgo(date) : null);

/** Spaced-repetition review session: one card at a time, flip, rate 1–4, undo. */
const ReviewPage = () => {
  const { t } = useTranslation("review");
  const [searchParams] = useSearchParams();
  const deckId = searchParams.get("deck") || undefined;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.reviewQueue(deckId),
    queryFn: () => reviewService.getQueue({ deckId }),
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
  });

  // The session = the fetched queue (a snapshot; refetched only on "Keep reviewing") plus this
  // session's progress. Cards rated "Again" are appended to `extra` to come back at the end.
  const EMPTY_PROGRESS = { extra: [], index: 0, results: [], history: [], elapsedMs: 0 };
  const [progress, setProgress] = useState(EMPTY_PROGRESS);
  const [revealed, setRevealed] = useState(false);
  const shownAt = useRef(0);
  const startedAt = useRef(0);
  const pending = useRef(new Map()); // clientId -> Promise<{ reviewId }>

  useEffect(() => {
    if (data) {
      startedAt.current = Date.now();
      shownAt.current = Date.now();
    }
  }, [data]);

  const session = useMemo(
    () => (data ? { ...progress, queue: [...data.cards, ...progress.extra] } : null),
    [data, progress]
  );

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["review", "stats"] });
    queryClient.invalidateQueries({ queryKey: queryKeys.flashcardSets });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
  }, [queryClient]);

  const rateMutation = useMutation({
    mutationFn: ({ cardId, rating, durationMs, clientId }) => reviewService.rate(cardId, { rating, durationMs, clientId }),
    retry: 3, // safe: the clientId makes retries idempotent on the server
    onError: () => toast.error(t("saveFailed"), { id: "review-save" }),
    onSettled: invalidate,
  });

  const current = session?.queue[session.index];
  const done = session ? session.index >= session.queue.length : false;

  const rate = useCallback(
    (rating) => {
      if (!current || !revealed) return;
      const clientId = newClientId();
      const promise = rateMutation.mutateAsync({
        cardId: current.id,
        rating,
        durationMs: Date.now() - shownAt.current,
        clientId,
      });
      promise.catch(() => {});
      pending.current.set(clientId, promise);
      const elapsedMs = Date.now() - startedAt.current;
      setProgress((p) => ({
        ...p,
        // Forgotten cards come back at the end of this session
        extra: rating === 1 ? [...p.extra, { ...current, state: current.state === 2 ? 3 : 1, intervals: null }] : p.extra,
        elapsedMs,
        index: p.index + 1,
        results: [...p.results, { cardId: current.id, rating }],
        history: [...p.history, { clientId, index: p.index, extraLength: p.extra.length }],
      }));
      setRevealed(false);
      shownAt.current = Date.now();
    },
    [current, revealed, rateMutation]
  );

  const undo = useCallback(async () => {
    const last = session?.history.at(-1);
    if (!last) return;
    try {
      const { reviewId } = await pending.current.get(last.clientId);
      await reviewService.undo(reviewId);
      setProgress((p) => ({
        ...p,
        extra: p.extra.slice(0, last.extraLength), // drop the re-queued copy, if any
        index: last.index,
        results: p.results.slice(0, -1),
        history: p.history.slice(0, -1),
      }));
      setRevealed(false);
      toast(t("undone"), { icon: "↩️", id: "review-undo" });
      invalidate();
    } catch (err) {
      toast.error(err?.message || t("saveFailed"));
    }
  }, [session, t, invalidate]);

  // Keyboard: Space/Enter reveal, 1–4 rate, Z undo, Esc exit
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.("input, textarea, [contenteditable]") || e.metaKey && e.key !== "z") return;
      if (e.key === "Escape") return navigate(deckId ? "/flashcards" : "/dashboard");
      if ((e.key === "z" || e.key === "Z") && !e.altKey) { e.preventDefault(); return undo(); }
      if (done || !current) return;
      if (!revealed && (e.key === " " || e.key === "Enter")) { e.preventDefault(); return setRevealed(true); }
      if (revealed && ["1", "2", "3", "4"].includes(e.key)) { e.preventDefault(); return rate(Number(e.key)); }
      if (revealed && e.key === " ") { e.preventDefault(); return rate(3); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, revealed, done, rate, undo, navigate, deckId]);

  const summary = useMemo(() => {
    if (!session) return null;
    const firstTries = new Map();
    for (const r of session.results) if (!firstTries.has(r.cardId)) firstTries.set(r.cardId, r.rating);
    const total = firstTries.size;
    const remembered = [...firstTries.values()].filter((r) => r > 1).length;
    return {
      reviewed: total,
      accuracy: total ? Math.round((remembered / total) * 100) : 0,
      minutes: Math.max(1, Math.round((session.elapsedMs || 0) / 60000)),
    };
  }, [session]);

  // The "Gobez!" moment for a strong session
  const celebrated = useRef(false);
  const gobez = done && summary && summary.reviewed >= 5 && summary.accuracy >= 80;
  useEffect(() => {
    if (gobez && !celebrated.current) {
      celebrated.current = true;
      celebrate();
    }
  }, [gobez]);

  const header = (
    <PageHeader
      title={deckId ? t("deckTitle") : t("title")}
      description={t("description")}
      actions={
        session && !done && session.history.length > 0 ? (
          <Button variant="ghost" leftIcon={Undo2} onClick={undo}>{t("undo")}</Button>
        ) : null
      }
    />
  );

  if (isPending || (!session && !isError)) {
    return (
      <div className="mx-auto max-w-2xl" aria-hidden="true">
        <Skeleton className="mb-6 h-8 w-40" />
        <Skeleton className="h-80" />
      </div>
    );
  }
  if (isError) return <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />;

  // Nothing to review
  if (session.queue.length === 0) {
    const hasCards = data.counts.newRemainingAfterToday > 0 || data.nextDueAt;
    return (
      <div className="mx-auto max-w-2xl">
        {header}
        <EmptyState
          icon={CheckCircle2}
          title={t("empty.title")}
          description={
            hasCards
              ? `${t("empty.description")} ${data.nextDueAt ? t("empty.nextDue", { time: relativeDue(data.nextDueAt) }) : ""}`
              : t("empty.noCards")
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button as={Link} to="/library" leftIcon={Library}>{t("empty.library")}</Button>
              <Button as={Link} to="/documents" variant="secondary">{t("empty.documents")}</Button>
            </div>
          }
        />
      </div>
    );
  }

  // Session summary
  if (done) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="p-8 text-center">
          <div className={cn("mx-auto flex size-14 items-center justify-center rounded-2xl", gobez ? "bg-accent-soft text-accent-text" : "bg-success-soft text-success")}>
            {gobez ? <Sparkles className="size-7" aria-hidden="true" /> : <CheckCircle2 className="size-7" aria-hidden="true" />}
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-fg">{gobez ? t("summary.gobezTitle") : t("summary.title")}</h1>
          <p className="mt-1 text-muted">{t("summary.reviewed", { count: summary.reviewed })}</p>
          <dl className="mx-auto mt-6 grid max-w-sm grid-cols-2 gap-3">
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-subtle">{t("summary.accuracy")}</dt>
              <dd className="text-xl font-semibold tabular-nums text-fg">{summary.accuracy}%</dd>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <dt className="text-xs text-subtle">{t("summary.time")}</dt>
              <dd className="text-xl font-semibold tabular-nums text-fg">{t("summary.minutes", { count: summary.minutes })}</dd>
            </div>
          </dl>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            <Button
              leftIcon={RotateCcw}
              onClick={async () => {
                // Load the fresh queue first, so already-rated cards never flash back
                await refetch();
                celebrated.current = false;
                setProgress(EMPTY_PROGRESS);
              }}
            >
              {t("summary.continue")}
            </Button>
            <Button as={Link} to="/dashboard" variant="secondary">{t("summary.dashboard")}</Button>
            <Button as={Link} to="/flashcards" variant="ghost">{t("summary.flashcards")}</Button>
          </div>
        </Card>
      </div>
    );
  }

  const total = session.queue.length;
  return (
    <div className="mx-auto max-w-2xl">
      {header}

      <div className="mb-4 flex items-center gap-3">
        <Progress value={session.index} max={total} label={t("progressLabel")} className="flex-1" />
        <span className="shrink-0 text-sm tabular-nums text-muted">{t("progress", { done: session.index, total })}</span>
        <Button variant="ghost" size="icon-sm" aria-label={t("exit")} onClick={() => navigate(deckId ? "/flashcards" : "/dashboard")}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <Card className="flex min-h-80 flex-col p-6 sm:p-8" aria-live="polite">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-subtle">
          <Badge tone={STATE_TONE[current.state] || "neutral"}>{t(`state.${STATE_KEYS[current.state] || "new"}`)}</Badge>
          {current.documentTitle && <span className="truncate">{current.documentTitle}</span>}
        </div>
        <p className="text-xs font-medium uppercase tracking-wide text-subtle">{t("question")}</p>
        {current.image && <QuestionImage name={current.image} size={120} className="mt-3 py-4" />}
        <p className="mt-2 text-lg font-medium leading-relaxed text-fg sm:text-xl">
          <QuestionText text={current.question} />
        </p>

        {revealed ? (
          <div className="mt-6 border-t border-border pt-6 animate-in fade-in-0 slide-in-from-bottom-1 duration-200">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle">{t("answer")}</p>
            <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-fg">{current.answer}</p>
          </div>
        ) : (
          <div className="mt-auto pt-8">
            <Button size="lg" fullWidth onClick={() => setRevealed(true)} autoFocus>
              {t("showAnswer")}
              <kbd className="ml-2 rounded border border-white/30 px-1.5 text-xs font-normal opacity-80 max-sm:hidden">{t("showAnswerHint")}</kbd>
            </Button>
          </div>
        )}
      </Card>

      {revealed && (
        <div className="mt-4" role="group" aria-label={t("ratingsLabel")}>
          <p className="mb-2 text-center text-sm text-muted">{t("ratingsLabel")}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[1, 2, 3, 4].map((rating) => (
              <button
                key={rating}
                type="button"
                onClick={() => rate(rating)}
                className={cn(
                  "flex flex-col items-center rounded-xl border-2 px-3 py-3 text-center transition-colors pointer-coarse:py-4",
                  RATING_STYLES[rating]
                )}
              >
                <span className="text-sm font-semibold">
                  {t(`ratings.${rating}`)}
                  <kbd className="ml-1.5 text-xs font-normal opacity-60 max-sm:hidden">{rating}</kbd>
                </span>
                <span className="mt-0.5 text-xs opacity-80">
                  {current.intervals?.[rating] != null ? formatInterval(current.intervals[rating]) : t(`ratingHints.${rating}`)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-subtle max-sm:hidden">
        <Keyboard className="size-3.5" aria-hidden="true" />
        {t("keyboardHelp")}
      </p>
      {data.counts && (
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-subtle">
          <Clock className="size-3.5" aria-hidden="true" />
          {t("remaining", { due: data.counts.due, new: data.counts.new })}
        </p>
      )}
    </div>
  );
};

export default ReviewPage;
