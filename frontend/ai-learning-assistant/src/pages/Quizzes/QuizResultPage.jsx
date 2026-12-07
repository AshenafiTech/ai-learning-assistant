import React, { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  CircleDashed,
  Layers,
  MinusCircle,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { formatDateTime } from "../../lib/format";
import { celebrate } from "../../lib/celebrate";
import { cn } from "../../lib/cn";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../../components/ui";
import { AnswerDetails, ExplainMistake, GradeBadge } from "../../components/quizzes/QuizParts";
import { QuestionImage } from "../../components/prep/RoadSign";
import ReportQuestion from "../../components/prep/ReportQuestion";
import QuestionText from "../../components/quizzes/QuestionText";
import prepService from "../../services/prepService";
import {
  answerFor,
  formatDuration,
  formatPoints,
  GOBEZ_SCORE,
  justSubmitted,
  SCORE_TEXT,
  scoreTone,
} from "../../components/quizzes/quizUtils";

const LETTERS = "ABCDEFGH";

const OPTION_STYLES = {
  correct: "border-success/50 bg-success-soft",
  wrong: "border-danger/50 bg-danger-soft",
  neutral: "border-border bg-surface",
};

const ResultsSkeleton = () => (
  <div className="mx-auto max-w-3xl" aria-hidden="true">
    <Skeleton className="mb-3 h-4 w-40" />
    <Skeleton className="mb-6 h-8 w-2/3" />
    <Skeleton className="mb-6 h-64 w-full" />
    <Skeleton className="h-40 w-full" />
  </div>
);

/** "Exam · 10-minute timer" / "Practice". */
const useModeLabel = () => {
  const { t } = useTranslation("quizzes");
  return (attempt) =>
    attempt.mode === "exam" && attempt.timeLimitSec
      ? t("summary.examTimed", { count: Math.round(attempt.timeLimitSec / 60) })
      : t(`mode.${attempt.mode}`);
};

const ChoiceReview = ({ question, answer }) => {
  const { t } = useTranslation("quizzes");
  return (
    <ul className="mt-4 space-y-2">
      {question.options.map((option, i) => {
        const isCorrect = option === question.correctAnswer;
        const isYours = option === answer?.response;
        const state = isCorrect ? "correct" : isYours ? "wrong" : "neutral";
        return (
          <li key={`${i}-${option}`} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2.5", OPTION_STYLES[state])}>
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border-strong text-xs font-semibold text-muted"
            >
              {question.type === "truefalse" ? i + 1 : LETTERS[i]}
            </span>
            <span className="min-w-0 flex-1 text-sm text-fg">{option}</span>
            {isYours && <span className="shrink-0 text-xs font-medium text-muted">{t("review.yours")}</span>}
            {isCorrect && <CheckCircle2 className="size-5 shrink-0 text-success" role="img" aria-label={t("review.correctAnswer")} />}
            {!isCorrect && isYours && <XCircle className="size-5 shrink-0 text-danger" role="img" aria-label={t("grade.incorrect")} />}
          </li>
        );
      })}
    </ul>
  );
};

const WEAK = 0.7;

/** Exam prep results by unit, with a shortcut to practise the weakest one. */
const UnitBreakdown = ({ attempt }) => {
  const { t } = useTranslation("prep");
  const navigate = useNavigate();
  const practise = useMutation({
    mutationFn: (unit) => prepService.startPractice(attempt.prep.track, unit),
    onSuccess: ({ quizId, attemptId }) => navigate(`/quizzes/${quizId}?attempt=${attemptId}`),
    onError: () => toast.error(t("track.startFailed")),
  });
  const weakest = [...attempt.units].sort((a, b) => a.correct / a.total - b.correct / b.total)[0];
  const showPractice = weakest && weakest.correct / weakest.total < 1;

  return (
    <section className="mb-8" aria-labelledby="by-unit">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="by-unit" className="text-lg font-semibold text-fg">
          {t("results.byUnit")}
        </h2>
        {showPractice && (
          <Button size="sm" leftIcon={Target} loading={practise.isPending} onClick={() => practise.mutate(weakest.id)}>
            {t("results.practiseUnit", { unit: weakest.title })}
          </Button>
        )}
      </div>
      {attempt.prep.passMark != null && (
        <p
          className={cn(
            "mb-3 rounded-xl px-4 py-3 text-sm font-medium",
            attempt.score >= attempt.prep.passMark ? "bg-success-soft text-success" : "bg-warning-soft text-fg"
          )}
        >
          {t(attempt.score >= attempt.prep.passMark ? "results.passed" : "results.notPassed", { passMark: attempt.prep.passMark })}
        </p>
      )}
      <Card as="ul" className="space-y-4 p-5">
        {attempt.units.map((unit) => {
          const share = unit.correct / unit.total;
          const weak = share < WEAK;
          return (
            <li key={unit.id}>
              <div className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 font-medium text-fg">{unit.title}</span>
                {weak && <Badge tone="warning">{t("results.weakSpot")}</Badge>}
                <span className="w-12 text-right font-semibold tabular-nums text-muted">
                  {unit.correct}/{unit.total}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                <div className={cn("h-full rounded-full", weak ? "bg-accent" : "bg-primary")} style={{ width: `${share * 100}%` }} />
              </div>
            </li>
          );
        })}
      </Card>
    </section>
  );
};

const ReviewItem = ({ attempt, question, pageDocumentId }) => {
  const { t } = useTranslation("quizzes");
  const answer = answerFor(attempt, question.index) || { grade: "incorrect", response: "" };
  const short = question.type === "short";
  return (
    <Card as="li" className="p-5 sm:p-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary-text">
          {t("take.questionLabel", { n: question.index + 1 })}
          <span className="font-normal normal-case tracking-normal text-subtle"> · {t(`types.${question.type || "mcq"}`)}</span>
        </p>
        <GradeBadge answer={answer} />
      </div>
      {question.image && <QuestionImage name={question.image} size={110} className="mb-3 py-3" />}
      <h3 className="font-semibold leading-snug text-fg">
        <QuestionText text={question.question} />
      </h3>

      {short ? (
        <div className="mt-4 rounded-lg border border-border p-3.5">
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-subtle">{t("take.yourAnswer")}</p>
          {answer.response ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{answer.response}</p>
          ) : (
            <p className="text-sm italic text-subtle">{t("grade.unanswered")}</p>
          )}
        </div>
      ) : (
        <ChoiceReview question={question} answer={answer} />
      )}

      <div className="mt-4">
        <AnswerDetails question={question} answer={answer} pageDocumentId={pageDocumentId} showCorrectAnswer={short} />
      </div>

      {answer.grade !== "correct" && (
        <div className="mt-4">
          <ExplainMistake
            attemptId={attempt._id}
            questionIndex={question.index}
            explanation={answer.aiExplanation}
            pageDocumentId={pageDocumentId}
          />
        </div>
      )}
      {attempt.prep && <ReportQuestion track={attempt.prep.track} languages={attempt.prep.languages} quizId={attempt.quizId} questionIndex={question.index} className="mt-3" />}
    </Card>
  );
};

/** Turn the attempt's missed questions into flashcards, then link to the deck. */
const CardsFromMistakes = ({ attempt, missed, documentId }) => {
  const { t } = useTranslation("quizzes");
  const queryClient = useQueryClient();
  const deckLink = documentId ? `/documents/${documentId}/flashcards` : "/flashcards";
  const mutation = useMutation({
    mutationFn: () => quizService.cardsFromMistakes(attempt._id),
    onSuccess: (result) => {
      for (const key of [queryKeys.flashcardSets, ["review"], queryKeys.dashboard]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      toast.success(
        (toastItem) => (
          <span>
            {result.added ? t("cards.added", { count: result.added }) : t("cards.alreadyAdded")}{" "}
            <Link
              to={deckLink}
              onClick={() => toast.dismiss(toastItem.id)}
              className="font-semibold text-primary-text underline underline-offset-2"
            >
              {t("cards.open")}
            </Link>
          </span>
        ),
        { id: "quiz-cards", duration: 8000 }
      );
    },
    onError: (error) => toast.error(error?.message || t("common:errors.generic")),
  });

  if (mutation.isSuccess) {
    return (
      <Button as={Link} to={deckLink} variant="secondary" leftIcon={Layers}>
        {t("cards.open")}
      </Button>
    );
  }
  return (
    <Button variant="secondary" leftIcon={Layers} loading={mutation.isPending} onClick={() => mutation.mutate()}>
      {t("cards.make", { count: missed })}
    </Button>
  );
};

const Stat = ({ label, value, hint }) => (
  <div className="rounded-xl bg-surface-2 p-3 text-left">
    <dt className="text-xs text-subtle">{label}</dt>
    <dd className="mt-0.5 font-semibold tabular-nums text-fg">{value}</dd>
    {hint && <dd className="mt-0.5 text-[11px] leading-snug text-subtle">{hint}</dd>}
  </div>
);

const AttemptResults = ({ quizId, attempt, attempts }) => {
  const { t } = useTranslation("quizzes");
  const modeLabel = useModeLabel();
  const [mistakesOnly, setMistakesOnly] = useState(false);

  // The "Gobez!" moment, right after submitting a strong attempt (not on later visits)
  useEffect(() => {
    if (!justSubmitted.has(attempt._id)) return;
    justSubmitted.delete(attempt._id);
    if (attempt.score >= GOBEZ_SCORE) celebrate();
  }, [attempt._id, attempt.score]);

  const score = attempt.score ?? 0;
  const tone = scoreTone(score);
  const gobez = score >= GOBEZ_SCORE;
  const documentId = attempt.document?._id || attempt.documentId;
  const pageDocumentId = attempt.document?.sourceType === "pdf" ? attempt.document._id : null;
  const answers = attempt.answers || [];
  const counts = {
    correct: answers.filter((a) => a.grade === "correct").length,
    partial: answers.filter((a) => a.grade === "partial").length,
    incorrect: answers.filter((a) => a.grade === "incorrect" && a.response).length,
    unanswered: answers.filter((a) => !a.response).length,
  };
  const missed = answers.filter((a) => a.grade !== "correct").length;
  const shown = mistakesOnly
    ? attempt.questions.filter((q) => answerFor(attempt, q.index)?.grade !== "correct")
    : attempt.questions;
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score ?? 0)) : null;
  const message = score >= GOBEZ_SCORE ? "great" : score >= 50 ? "good" : "keepGoing";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={
          <Link
            to={attempt.prep ? `/prep/${attempt.prep.track}` : documentId ? `/documents/${documentId}?tab=quizzes` : "/quizzes"}
            className="mb-3 inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {attempt.prep ? t("prep:results.backToTrack") : documentId ? t("take.backToDocument") : t("take.allQuizzes")}
          </Link>
        }
        title={attempt.title || t("summary.title")}
        description={[attempt.document?.title, attempt.completedAt && t("summary.completed", { date: formatDateTime(attempt.completedAt) })]
          .filter(Boolean)
          .join(" · ")}
      />

      <Card className="mb-8 p-6 text-center sm:p-8">
        <div
          className={cn(
            "mx-auto mb-3 flex size-12 items-center justify-center rounded-xl",
            gobez ? "bg-accent-soft text-accent-text" : "bg-primary-soft text-primary-text"
          )}
        >
          {gobez ? <Sparkles className="size-6" aria-hidden="true" /> : <Trophy className="size-6" aria-hidden="true" />}
        </div>
        <h2 className="font-display text-xl font-extrabold tracking-tight text-fg">
          {gobez ? t("summary.gobez") : t("summary.title")}
        </h2>
        <p className={cn("mt-1 text-5xl font-bold tabular-nums", SCORE_TEXT[tone])}>
          <span className="sr-only">{t("summary.scoreLabel")} </span>
          {score}%
        </p>
        <p className="mt-2 text-muted">{t(`summary.message.${message}`)}</p>

        <dl className="mx-auto mt-6 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat
            label={t("summary.points")}
            value={t("summary.pointsValue", { points: formatPoints(attempt.points), total: attempt.totalQuestions })}
            hint={counts.partial ? t("summary.partialHint") : null}
          />
          <Stat label={t("summary.time")} value={formatDuration(attempt.durationMs) || "—"} />
          <Stat label={t("summary.mode")} value={modeLabel(attempt)} />
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Badge tone="success" icon={CheckCircle2}>{t("summary.correct", { count: counts.correct })}</Badge>
          {counts.partial > 0 && <Badge tone="warning" icon={MinusCircle}>{t("summary.partial", { count: counts.partial })}</Badge>}
          {counts.incorrect > 0 && <Badge tone="danger" icon={XCircle}>{t("summary.incorrect", { count: counts.incorrect })}</Badge>}
          {counts.unanswered > 0 && <Badge icon={CircleDashed}>{t("summary.unanswered", { count: counts.unanswered })}</Badge>}
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-border pt-6 sm:flex-row sm:flex-wrap sm:justify-center">
          <Button as={Link} to={`/quizzes/${quizId}`} leftIcon={RotateCcw}>
            {t("summary.retake")}
          </Button>
          {missed > 0 && <CardsFromMistakes attempt={attempt} missed={missed} documentId={documentId} />}
        </div>
      </Card>

      {attempt.units?.length > 0 && <UnitBreakdown attempt={attempt} />}

      {attempts.length > 1 && (
        <section className="mb-8" aria-labelledby="attempt-history">
          <h2 id="attempt-history" className="mb-3 text-lg font-semibold text-fg">
            {t("history.title")}
          </h2>
          <Card>
            <ul className="divide-y divide-border">
              {attempts.map((a) => {
                const current = a._id === attempt._id;
                return (
                  <li key={a._id}>
                    <Link
                      to={{ search: `?attempt=${a._id}` }}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex min-h-14 items-center gap-3 px-4 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl",
                        current ? "bg-primary-soft/60" : "hover:bg-surface-2"
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-fg">{formatDateTime(a.completedAt)}</span>
                        <span className="block text-xs text-subtle">
                          {[modeLabel(a), formatDuration(a.durationMs)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {current && <span className="sr-only">{t("history.viewing")}</span>}
                      {a.score === best && <Badge tone="success" icon={Trophy}>{t("history.best")}</Badge>}
                      <span className={cn("w-12 text-right text-base font-semibold tabular-nums", SCORE_TEXT[scoreTone(a.score ?? 0)])}>
                        {a.score ?? 0}%
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      )}

      <section aria-labelledby="answer-review" className="mb-12">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="answer-review" className="text-lg font-semibold text-fg">
            {t("review.title")}
          </h2>
          {missed > 0 && missed < attempt.questions.length && (
            <Button variant="ghost" size="sm" aria-pressed={mistakesOnly} onClick={() => setMistakesOnly((v) => !v)}>
              {mistakesOnly ? t("review.showAll") : t("review.mistakesOnly", { count: missed })}
            </Button>
          )}
        </div>
        <ol className="space-y-4">
          {shown.map((question) => (
            <ReviewItem key={question.index} attempt={attempt} question={question} pageDocumentId={pageDocumentId} />
          ))}
        </ol>
      </section>
    </div>
  );
};

/**
 * /quizzes/:quizId/results — the latest completed attempt, or ?attempt=<id> for an earlier one.
 */
const QuizResultPage = () => {
  const { t } = useTranslation("quizzes");
  const { quizId } = useParams();
  const [searchParams] = useSearchParams();
  const attemptParam = searchParams.get("attempt");

  const attemptsQuery = useQuery({
    queryKey: queryKeys.quizAttempts(quizId),
    queryFn: () => quizService.listAttempts(quizId),
  });
  const attempts = attemptsQuery.data || [];
  const attemptId = attemptParam || attempts[0]?._id;

  const attemptQuery = useQuery({
    queryKey: queryKeys.quizAttempt(attemptId),
    queryFn: () => quizService.getAttempt(attemptId),
    enabled: Boolean(attemptId),
  });

  if ((!attemptParam && attemptsQuery.isPending) || (attemptId && attemptQuery.isPending)) return <ResultsSkeleton />;

  const error = attemptQuery.error || (!attemptParam && attemptsQuery.error);
  if (error) {
    const notFound = error.status === 404;
    return (
      <ErrorState
        title={t(notFound ? "results.notFound" : "results.error")}
        message={notFound ? t("results.notFoundHint") : error.message}
        onRetry={notFound ? undefined : () => (attemptQuery.error ? attemptQuery.refetch() : attemptsQuery.refetch())}
      />
    );
  }

  if (!attemptId) {
    return (
      <EmptyState
        icon={BarChart3}
        title={t("results.emptyTitle")}
        description={t("results.emptyDescription")}
        action={
          <Button as={Link} to={`/quizzes/${quizId}`} leftIcon={Play}>
            {t("card.start")}
          </Button>
        }
      />
    );
  }

  const attempt = attemptQuery.data;
  if (attempt.status !== "completed") return <Navigate to={`/quizzes/${quizId}?attempt=${attempt._id}`} replace />;

  return <AttemptResults key={attempt._id} quizId={quizId} attempt={attempt} attempts={attempts} />;
};

export default QuizResultPage;
