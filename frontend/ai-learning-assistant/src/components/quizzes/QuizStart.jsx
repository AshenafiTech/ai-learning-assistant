import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ArrowLeft, BarChart3, GraduationCap, History, Lightbulb, Play, Timer, Trophy } from "lucide-react";
import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { cn } from "../../lib/cn";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from "../ui";
import { QuizMeta } from "./QuizCard";
import { questionCountOf, quizDocumentIdOf, quizTypesOf, scoreTone, TIMER_MINUTES } from "./quizUtils";

const MODES = [
  { id: "practice", icon: Lightbulb },
  { id: "exam", icon: GraduationCap },
];

const Option = ({ name, checked, onChange, className, children }) => (
  <label
    className={cn(
      "relative flex cursor-pointer rounded-xl border-2 transition-colors",
      "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
      checked ? "border-primary bg-primary-soft" : "border-border bg-surface hover:border-border-strong hover:bg-surface-2",
      className
    )}
  >
    <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
    {children}
  </label>
);

/** Before an attempt: resume the unfinished one, or pick Practice or Exam (with an optional timer). */
const QuizStart = ({ quizId }) => {
  const { t } = useTranslation("quizzes");
  const queryClient = useQueryClient();
  const [, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState("practice");
  const [minutes, setMinutes] = useState(0);

  const { data: quiz, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.quiz(quizId),
    queryFn: () => quizService.getQuizById(quizId),
    staleTime: 0,
  });

  const openAttempt = (view) => {
    // Seed the attempt (the start response includes its document) and enter it. No refetch here:
    // on a slow connection it could arrive after the first answer and hide its feedback.
    queryClient.setQueryData(queryKeys.quizAttempt(view._id), view);
    queryClient.invalidateQueries({ queryKey: queryKeys.quizzes });
    setSearchParams({ attempt: view._id });
  };

  const start = useMutation({
    mutationFn: (options) => quizService.startAttempt(quizId, options),
    onSuccess: (view, options) => {
      if (view.resumed && view.answers?.length && view.mode !== options.mode) {
        toast(t("start.resumedOther", { mode: t(`mode.${view.mode}`) }), { id: "quiz-resumed" });
      }
      openAttempt(view);
    },
    onError: (err) => toast.error(err?.message || t("common:errors.generic")),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl" role="status" aria-label={t("loading")}>
        <Skeleton className="mb-3 h-4 w-36" />
        <Skeleton className="mb-2 h-8 w-2/3" />
        <Skeleton className="mb-6 h-4 w-1/2" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (isError) {
    const notFound = error?.status === 404;
    return (
      <ErrorState
        title={t(notFound ? "take.notFound" : "take.loadError")}
        message={notFound ? t("take.notFoundHint") : error?.message}
        onRetry={notFound ? undefined : refetch}
      />
    );
  }

  if (!quiz || !questionCountOf(quiz)) return <EmptyState title={t("take.noQuestions")} />;

  const documentId = quizDocumentIdOf(quiz);
  const resume = quiz.inProgress;
  // A resumed attempt keeps its mode once something is answered; before that, picking a mode restarts it
  const canChooseMode = !resume || !resume.answered;
  const total = questionCountOf(quiz);
  const attempts = quiz.attemptCount || 0;
  const hasShort = quizTypesOf(quiz).includes("short");

  const startAttempt = () =>
    start.mutate({ mode, timeLimitSec: mode === "exam" && minutes ? minutes * 60 : undefined });
  // Straight back in: the attempt (and its timer) stays exactly as it was
  const resumeAttempt = () => setSearchParams({ attempt: resume.attemptId });

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to={documentId ? `/documents/${documentId}?tab=quizzes` : "/quizzes"}
        className="mb-3 inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {documentId ? t("take.backToDocument") : t("take.allQuizzes")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight text-fg">{quiz.title}</h1>
      <QuizMeta quiz={quiz} className="mt-1 text-sm text-muted" />

      {attempts > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge tone={scoreTone(quiz.bestScore ?? 0)} icon={Trophy}>
            {t("start.best", { score: quiz.bestScore ?? 0 })}
          </Badge>
          <Badge icon={History}>{t("card.attempts", { count: attempts })}</Badge>
          <Button as={Link} to={`/quizzes/${quizId}/results`} variant="link" size="sm" leftIcon={BarChart3} className="ml-1">
            {t("start.seeResults")}
          </Button>
        </div>
      )}

      {resume && (
        <Card className="mt-6 border-2 border-primary/40 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">{t("start.unfinished")}</p>
          <p className="mt-1 font-semibold text-fg">
            {t("start.unfinishedDetail", {
              mode: t(`mode.${resume.mode}`),
              answered: resume.answered || 0,
              total,
            })}
          </p>
          <p className="mt-0.5 text-sm text-muted">{t("start.startedAgo", { time: timeAgo(resume.startedAt) })}</p>
          <Button
            className="mt-4"
            size="lg"
            leftIcon={Play}
            onClick={resumeAttempt}
            disabled={start.isPending}
            autoFocus
            fullWidth
          >
            {t("start.resume")}
          </Button>
          {!canChooseMode && <p className="mt-3 text-xs text-subtle">{t("start.finishFirst")}</p>}
        </Card>
      )}

      {canChooseMode && (
        <Card className="mt-6 p-5">
          <fieldset>
            <legend className="text-base font-semibold text-fg">
              {resume ? t("start.orStartOver") : t("start.chooseMode")}
            </legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {MODES.map(({ id, icon: Icon }) => (
                <Option key={id} name="quiz-mode" checked={mode === id} onChange={() => setMode(id)} className="gap-3 p-4">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      mode === id ? "bg-primary text-primary-fg" : "bg-surface-2 text-muted"
                    )}
                    aria-hidden="true"
                  >
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-fg">{t(`mode.${id}`)}</span>
                    <span className="mt-0.5 block text-sm text-muted">{t(`start.${id}Description`)}</span>
                  </span>
                </Option>
              ))}
            </div>
          </fieldset>

          {mode === "exam" && (
            <fieldset className="mt-5">
              <legend className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-fg">
                <Timer className="size-4 text-muted" aria-hidden="true" />
                {t("start.timer")}
              </legend>
              <div className="grid grid-cols-5 gap-2">
                {TIMER_MINUTES.map((value) => (
                  <Option
                    key={value}
                    name="quiz-timer"
                    checked={minutes === value}
                    onChange={() => setMinutes(value)}
                    className="min-h-11 items-center justify-center px-1 text-sm font-medium text-fg"
                  >
                    {value ? t("start.minutes", { count: value }) : t("start.timerOff")}
                  </Option>
                ))}
              </div>
            </fieldset>
          )}

          {hasShort && <p className="mt-4 text-xs text-subtle">{t(`start.shortNote.${mode}`)}</p>}

          <Button
            className="mt-5"
            size="lg"
            fullWidth
            leftIcon={Play}
            variant={resume ? "secondary" : "primary"}
            onClick={startAttempt}
            loading={start.isPending}
            autoFocus={!resume}
          >
            {t(attempts ? "start.retake" : "start.start", { mode: t(`mode.${mode}`) })}
          </Button>
          <p className="mt-2 text-center text-xs text-subtle">{t("start.questionsCount", { count: total })}</p>
        </Card>
      )}
    </div>
  );
};

export default QuizStart;
