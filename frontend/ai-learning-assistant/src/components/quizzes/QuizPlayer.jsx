import React, { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  Flag,
  Keyboard,
  Loader2,
  MinusCircle,
  Send,
  XCircle,
} from "lucide-react";
import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/cn";
import { Badge, Button, Card, ConfirmDialog, ErrorState, Progress, Skeleton } from "../ui";
import QuestionInput from "./QuestionInput";
import { AnswerDetails } from "./QuizParts";
import { QuestionImage } from "../prep/RoadSign";
import ReportQuestion from "../prep/ReportQuestion";
import QuestionText from "./QuestionText";
import { createAnswerStore } from "./answerStore";
import useCountdown from "./useCountdown";
import { answerFor, formatClock, isGraded, justSubmitted } from "./quizUtils";

const WARNING_MS = 60 * 1000;

const FEEDBACK = {
  correct: { icon: CheckCircle2, box: "border-success/40 bg-success-soft/60", text: "text-success" },
  partial: { icon: MinusCircle, box: "border-warning/40 bg-warning-soft/60", text: "text-warning" },
  incorrect: { icon: XCircle, box: "border-danger/40 bg-danger-soft/60", text: "text-danger" },
};

const GRID = {
  empty: "border-border bg-surface text-muted hover:border-border-strong",
  draft: "border-primary/50 bg-surface text-primary-text",
  answered: "border-transparent bg-primary-soft text-primary-text",
  correct: "border-transparent bg-success-soft text-success",
  partial: "border-transparent bg-warning-soft text-warning",
  incorrect: "border-transparent bg-danger-soft text-danger",
};

const isTyping = (el) => Boolean(el?.closest?.('textarea, select, [contenteditable="true"], input:not([type="radio"])'));

/** Practice: right after "Check", what was right and why. */
const PracticeFeedback = ({ question, answer, pageDocumentId }) => {
  const { t } = useTranslation("quizzes");
  const style = FEEDBACK[answer.grade] || FEEDBACK.incorrect;
  const Icon = style.icon;
  return (
    <div className={cn("mt-5 rounded-xl border p-4 animate-in fade-in-0 slide-in-from-bottom-1 duration-200", style.box)}>
      <p className={cn("mb-3 flex items-center gap-2 font-semibold", style.text)}>
        <Icon className="size-5" aria-hidden="true" />
        {t(`feedback.${answer.grade}`)}
      </p>
      <AnswerDetails
        question={question}
        answer={answer}
        pageDocumentId={pageDocumentId}
        showCorrectAnswer={answer.grade !== "correct" || question.type === "short"}
      />
    </div>
  );
};

/** Exam: "Saving…", "Saved", or failed saves with a retry. */
const SaveIndicator = ({ snapshot, onRetry }) => {
  const { t } = useTranslation("quizzes");
  const pending = Object.keys(snapshot.local).filter((i) => snapshot.local[i] !== snapshot.confirmed[i]);
  const failed = pending.filter((i) => snapshot.status[i]?.state === "error");
  if (failed.length) {
    return (
      <span role="alert" className="inline-flex items-center gap-1.5 text-xs font-medium text-danger">
        <CloudOff className="size-3.5 shrink-0" aria-hidden="true" />
        {t("save.failed", { count: failed.length })}
        <button
          type="button"
          onClick={onRetry}
          className="min-h-8 rounded px-1 font-semibold whitespace-nowrap underline underline-offset-2 hover:no-underline pointer-coarse:min-h-10"
        >
          {t("save.retry")}
        </button>
      </span>
    );
  }
  if (pending.length) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-subtle">
        <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
        {t("save.saving")}
      </span>
    );
  }
  if (Object.keys(snapshot.confirmed).length) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-subtle">
        <Check className="size-3.5" aria-hidden="true" />
        {t("save.saved")}
      </span>
    );
  }
  return null;
};

const TimerBadge = ({ remaining }) => {
  const { t } = useTranslation("quizzes");
  const warning = remaining <= WARNING_MS;
  return (
    <span
      role="timer"
      aria-label={t("timer.label", { time: formatClock(remaining) })}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums",
        warning ? "bg-danger-soft text-danger motion-safe:animate-pulse" : "bg-surface-2 text-fg"
      )}
    >
      <Clock className="size-4" aria-hidden="true" />
      {formatClock(remaining)}
    </span>
  );
};

/** Taking an attempt that's in progress. Everything answered lives on the server, so a refresh resumes it. */
const AttemptRunner = ({ quizId, attempt }) => {
  const { t } = useTranslation("quizzes");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const headingId = useId();
  const headingRef = useRef(null);
  const primaryRef = useRef(null);

  const exam = attempt.mode === "exam";
  const questions = attempt.questions;
  const total = questions.length;
  const documentId = attempt.document?._id || attempt.documentId;
  const pageDocumentId = attempt.document?.sourceType === "pdf" ? attempt.document._id : null;

  const [store] = useState(() => createAnswerStore({ attempt, queryClient }));
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);

  // The current question comes from ?q= (1-based), so a refresh returns to it; else the first unanswered
  const [index, setIndex] = useState(() => {
    const q = Number.parseInt(searchParams.get("q") ?? "", 10);
    if (q >= 1 && q <= total) return q - 1;
    const first = questions.findIndex((_, i) => !answerFor(attempt, i)?.response);
    return first === -1 ? 0 : first;
  });

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [timeUp, setTimeUp] = useState(false);
  const [warned, setWarned] = useState(false);
  const submittingRef = useRef(false);
  const focusAfterCheck = useRef(false);

  const valueFor = (i) => snapshot.local[i] ?? answerFor(attempt, i)?.response ?? "";
  const isAnswered = (i) => (exam ? valueFor(i).trim() !== "" : isGraded(answerFor(attempt, i)));
  const answeredCount = questions.filter((_, i) => isAnswered(i)).length;
  const unanswered = questions.map((_, i) => i).filter((i) => !isAnswered(i));
  const allAnswered = unanswered.length === 0;

  const question = questions[index];
  const answer = answerFor(attempt, index);
  const graded = !exam && isGraded(answer);
  const checking = snapshot.checking === index;
  const locked = submitting || timeUp || graded || checking;
  const value = valueFor(index);
  const checkError = snapshot.checkError?.index === index ? snapshot.checkError.message : null;
  const hasFailedSaves =
    exam && Object.keys(snapshot.local).some((i) => snapshot.local[i] !== snapshot.confirmed[i] && snapshot.status[i]?.state === "error");

  const focusSoon = (ref) => requestAnimationFrame(() => ref.current?.focus());

  const goTo = (next) => {
    if (next < 0 || next >= total || next === index) return;
    if (exam) store.save(index); // don't wait for the typing pause
    setIndex(next);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("q", String(next + 1));
        return params;
      },
      { replace: true }
    );
    focusSoon(headingRef);
  };

  const submit = async ({ auto = false } = {}) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    const unsaved = exam ? await store.flush() : 0;
    if (unsaved && !auto) {
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitError(t("submit.unsaved", { count: unsaved }));
      return;
    }
    try {
      const view = await quizService.submitAttempt(attempt._id);
      store.dispose();
      justSubmitted.add(attempt._id);
      navigate(`/quizzes/${quizId}/results?attempt=${attempt._id}`, { replace: true });
      queryClient.setQueryData(queryKeys.quizAttempt(attempt._id), (old) => ({ ...old, ...view }));
      for (const key of [queryKeys.quizzes, queryKeys.dashboard, queryKeys.documents, queryKeys.usage]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    } catch (error) {
      submittingRef.current = false;
      setSubmitting(false);
      const message = error?.message || t("common:errors.generic");
      setSubmitError(message);
      if (auto || !confirmOpen) toast.error(message);
    }
  };

  // The exam clock: a warning at one minute, and the attempt submits itself at zero
  const remaining = useCountdown(exam ? attempt.deadline : null, (ms) => {
    if (ms <= WARNING_MS && !warned) {
      setWarned(true);
      if (ms > 0) toast(t("timer.oneMinute"), { icon: "⏰", id: "quiz-one-minute" });
    }
    if (ms <= 0 && !submittingRef.current) {
      setTimeUp(true);
      setConfirmOpen(false);
      submit({ auto: true });
    }
  }, attempt.clockOffsetMs);

  // A save refused because time ran out: submit what's there
  const onTimeUp = useEffectEvent(() => {
    setTimeUp(true);
    setConfirmOpen(false);
    submit({ auto: true });
  });
  useEffect(() => {
    store.setOnTimeUp(() => onTimeUp());
    const retry = () => store.retryAll();
    window.addEventListener("online", retry);
    // Answers restored after a refresh go out again
    if (exam) store.retryAll();
    return () => {
      store.setOnTimeUp(null);
      window.removeEventListener("online", retry);
      store.detach();
    };
  }, [store, exam]);

  // Only failed saves are at risk when leaving (pending ones are kept for a refresh)
  useEffect(() => {
    if (!hasFailedSaves) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasFailedSaves]);

  const change = (next) => {
    if (locked) return;
    store.setLocal(index, next);
    if (!exam) return;
    if (question.type === "short") store.saveSoon(index);
    else store.save(index);
  };

  const check = async () => {
    if (locked || !value.trim()) return;
    const result = await store.check(index);
    if (!result) return;
    if (question.type === "short") queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    focusAfterCheck.current = true;
  };

  // Once the grade shows, Enter (on the focused button) moves on
  useEffect(() => {
    if (graded && focusAfterCheck.current) {
      focusAfterCheck.current = false;
      primaryRef.current?.focus();
    }
  }, [graded, index]);

  const finish = () => {
    if (!exam && allAnswered) submit();
    else {
      setSubmitError(null);
      setConfirmOpen(true);
    }
  };

  // The main button: Check → Next → … → See results (practice); Next → … → Submit (exam)
  let primaryAction;
  if (!exam && !graded) primaryAction = "check";
  else if (!exam && allAnswered) primaryAction = "results";
  else if (index < total - 1) primaryAction = "next";
  else if (!exam) primaryAction = "nextUnanswered";
  else primaryAction = "submit";

  const PRIMARY = {
    check: { label: checking ? t("take.checking") : t("take.check"), icon: Check },
    results: { label: t("take.seeResults"), icon: Flag },
    next: { label: t("take.next"), rightIcon: ChevronRight },
    nextUnanswered: { label: t("take.nextUnanswered"), rightIcon: ChevronRight },
    submit: { label: t("take.submit"), icon: Send },
  }[primaryAction];
  const primaryLoading = primaryAction === "check" ? checking : primaryAction === "results" || primaryAction === "submit" ? submitting : false;
  const primaryDisabled = (primaryAction === "check" && !value.trim()) || (timeUp && !primaryLoading);

  const runPrimary = () => {
    if (primaryAction === "check") check();
    else if (primaryAction === "next") goTo(index + 1);
    else if (primaryAction === "nextUnanswered") goTo(unanswered[0]);
    else finish();
  };

  // Keyboard: 1–4 choose, Enter checks or moves on, ←/→ move between questions
  const onKeyDown = useEffectEvent((e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || confirmOpen || submitting) return;
    if (document.querySelector("dialog[open]") || isTyping(e.target)) return;
    if (/^[1-9]$/.test(e.key) && question.options?.length) {
      const option = question.options[Number(e.key) - 1];
      if (option !== undefined && !locked) {
        e.preventDefault();
        change(option);
      }
      return;
    }
    if (e.key === "Enter" && !e.target?.closest?.("button, a")) {
      if (primaryDisabled || primaryLoading) return;
      e.preventDefault();
      runPrimary();
      return;
    }
    // ←/→ always change question (on an option too, so an exam answer can't change by accident); ↑/↓ move between options
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(index + (e.key === "ArrowRight" ? 1 : -1));
    }
  });
  useEffect(() => {
    const handler = (e) => onKeyDown(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const gridStatus = (i) => {
    if (exam) return isAnswered(i) ? "answered" : "empty";
    const a = answerFor(attempt, i);
    if (a?.grade) return a.grade;
    return snapshot.local[i]?.trim() ? "draft" : "empty";
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <Link
          to={attempt.prep ? `/prep/${attempt.prep.track}` : documentId ? `/documents/${documentId}?tab=quizzes` : "/quizzes"}
          className="inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("take.exit")}
        </Link>
        <div className="flex items-center gap-2">
          {remaining != null && <TimerBadge remaining={remaining} />}
          <Badge tone={exam ? "info" : "primary"}>{t(`mode.${attempt.mode}`)}</Badge>
        </div>
      </div>
      <h1 className="truncate text-xl font-semibold tracking-tight text-fg" title={attempt.title}>
        {attempt.title}
      </h1>
      <p className="sr-only" aria-live="assertive">
        {warned && remaining > 0 ? t("timer.oneMinute") : ""}
      </p>

      {timeUp && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1 font-medium">{submitting ? t("timer.submitting") : t("timer.up")}</span>
          {!submitting && (
            <Button size="sm" onClick={() => submit({ auto: true })} leftIcon={Send}>
              {t("take.submit")}
            </Button>
          )}
        </div>
      )}

      <div className="mt-5 mb-2 flex items-center justify-between gap-3 text-sm">
        <span className="font-medium whitespace-nowrap text-fg">{t("take.questionOf", { n: index + 1, total })}</span>
        <span className="whitespace-nowrap text-muted">{t("take.answered", { done: answeredCount, total })}</span>
      </div>
      <Progress value={answeredCount} max={total} label={t("take.progressLabel")} />
      {exam && (
        <div className="mt-1.5 flex min-h-8 items-center justify-end">
          <SaveIndicator snapshot={snapshot} onRetry={() => store.retryAll()} />
        </div>
      )}

      <Card className={cn(exam ? "mt-2" : "mt-5", "p-5 sm:p-6")}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-primary-text">
            {t("take.questionLabel", { n: index + 1 })}
          </span>
          <Badge>{t(`types.${question.type || "mcq"}`)}</Badge>
          {question.difficulty && <Badge>{t(`difficulty.${question.difficulty}`)}</Badge>}
        </div>
        {question.image && <QuestionImage name={question.image} className="mb-5" />}
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className="mb-5 text-lg font-semibold leading-relaxed text-fg focus:outline-none sm:text-xl"
        >
          <QuestionText text={question.question} />
        </h2>

        <QuestionInput
          key={index}
          question={question}
          value={value}
          onChange={change}
          onBlur={() => exam && store.save(index)}
          onSubmitShortcut={() => (exam ? goTo(index + 1) : check())}
          locked={locked}
          revealed={graded && question.correctAnswer !== undefined}
          answer={answer}
          labelledBy={headingId}
        />

        <div aria-live="polite">
          {graded && question.correctAnswer !== undefined && (
            <PracticeFeedback question={question} answer={answer} pageDocumentId={pageDocumentId} />
          )}
          {attempt.prep && graded && (
            <ReportQuestion key={index} track={attempt.prep.track} languages={attempt.prep.languages} quizId={quizId} questionIndex={index} className="mt-3" />
          )}
          {checking && question.type === "short" && (
            <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted">
              <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
              {t("take.grading")}
            </p>
          )}
        </div>
        {checkError && (
          <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">
            {t("take.checkFailed", { message: checkError })}
          </p>
        )}
      </Card>

      <div className="mt-4 flex items-center justify-between gap-3">
        <Button variant="secondary" leftIcon={ChevronLeft} onClick={() => goTo(index - 1)} disabled={index === 0}>
          {t("take.previous")}
        </Button>
        <Button
          ref={primaryRef}
          leftIcon={PRIMARY.icon}
          rightIcon={PRIMARY.rightIcon}
          onClick={runPrimary}
          disabled={primaryDisabled}
          loading={primaryLoading}
        >
          {PRIMARY.label}
        </Button>
      </div>

      <nav aria-label={t("take.questionsNav")} className="mt-8">
        <ol className="flex flex-wrap gap-2">
          {questions.map((q, i) => {
            const status = gridStatus(i);
            const failed = exam && snapshot.status[i]?.state === "error" && snapshot.local[i] !== snapshot.confirmed[i];
            return (
              <li key={q.index ?? i}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={t("take.gridLabel", { n: i + 1, status: t(`take.gridStatus.${status}`) })}
                  className={cn(
                    "relative flex size-10 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors pointer-coarse:size-11",
                    GRID[status],
                    i === index && "ring-2 ring-primary ring-offset-2 ring-offset-bg"
                  )}
                >
                  {i + 1}
                  {failed && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-danger" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="inline-flex items-center gap-1.5 text-xs text-subtle max-sm:hidden">
          <Keyboard className="size-3.5" aria-hidden="true" />
          {t(exam ? "take.keysExam" : "take.keysPractice")}
        </p>
        <Button
          variant={exam ? "secondary" : "ghost"}
          leftIcon={exam ? Send : Flag}
          onClick={finish}
          disabled={submitting || timeUp}
          className="max-sm:w-full"
        >
          {exam ? t("take.submitExam") : t("take.finishPractice")}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        onConfirm={() => submit()}
        loading={submitting}
        tone="primary"
        title={t(exam ? "submit.title" : "submit.practiceTitle")}
        description={
          unanswered.length
            ? t("submit.unanswered", { count: unanswered.length, answered: answeredCount, total })
            : t("submit.allAnswered", { count: total })
        }
        confirmLabel={t(exam ? "submit.confirm" : "submit.practiceConfirm")}
        cancelLabel={t("submit.keepGoing")}
      >
        {unanswered.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted">{t("submit.jumpTo")}</p>
            <ul className="flex flex-wrap gap-2">
              {unanswered.map((i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmOpen(false);
                      goTo(i);
                    }}
                    className="flex size-10 items-center justify-center rounded-lg border border-border bg-surface text-sm font-semibold tabular-nums text-muted hover:border-border-strong hover:text-fg"
                    aria-label={t("take.gridLabel", { n: i + 1, status: t("take.gridStatus.empty") })}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {submitError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
            {submitError}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
};

/** Loads the attempt; a finished one goes to its results. */
const QuizPlayer = ({ quizId, attemptId }) => {
  const { t } = useTranslation("quizzes");
  const { data: attempt, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.quizAttempt(attemptId),
    queryFn: () => quizService.getAttempt(attemptId),
    // Fresh on entry (another tab may have answered); after that, answers are merged in as they're saved
    staleTime: Infinity,
    refetchOnMount: "always",
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl" role="status" aria-label={t("loading")}>
        <Skeleton className="mb-3 h-4 w-28" />
        <Skeleton className="mb-6 h-7 w-2/3" />
        <Skeleton className="mb-5 h-2 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (isError || !attempt) {
    const notFound = error?.status === 404 || !attempt;
    return (
      <ErrorState
        title={t(notFound ? "take.attemptNotFound" : "take.loadError")}
        message={notFound ? t("take.attemptNotFoundHint") : error?.message}
        onRetry={notFound ? undefined : refetch}
      />
    );
  }

  if (attempt.status === "completed") {
    return <Navigate to={`/quizzes/${quizId}/results?attempt=${attempt._id}`} replace />;
  }

  return <AttemptRunner quizId={quizId} attempt={attempt} />;
};

export default QuizPlayer;
