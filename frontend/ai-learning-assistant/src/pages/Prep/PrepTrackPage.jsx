import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowLeft, ArrowRight, ChevronRight, Flame, Info, Languages, Play, RotateCcw, Timer } from "lucide-react";
import prepService from "../../services/prepService";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/cn";
import { Button, ErrorState, Skeleton } from "../../components/ui";

const LEVELS = ["mastered", "proficient", "familiar", "attempted", "not_started"];
// Mastery squares: different lightness as well as hue, so they read without colour too
const LEVEL_CLASS = {
  mastered: "bg-primary",
  proficient: "bg-primary/45",
  familiar: "bg-accent",
  attempted: "border-2 border-accent bg-transparent",
  not_started: "bg-surface-3",
};
const PROFICIENT = new Set(["proficient", "mastered"]);

const quizLink = ({ quizId, attemptId }) => `/quizzes/${quizId}?attempt=${attemptId}`;

const ReadinessRing = ({ value, label }) => {
  const circumference = 2 * Math.PI * 38;
  return (
    <div className="relative size-24 shrink-0">
      <svg viewBox="0 0 96 96" className="size-24 -rotate-90" role="img" aria-label={label}>
        <circle cx="48" cy="48" r="38" fill="none" strokeWidth="10" className="stroke-accent/25" />
        {value > 0 && (
          <circle
            cx="48"
            cy="48"
            r="38"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            className="stroke-accent motion-safe:transition-[stroke-dasharray] motion-safe:duration-700"
            strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
          />
        )}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-2xl font-extrabold tabular-nums text-fg">
        {value}%
      </span>
    </div>
  );
};

const Legend = () => {
  const { t } = useTranslation("prep");
  return (
    <ul aria-label={t("track.levelsLabel")} className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {LEVELS.map((level) => (
        <li key={level} className="flex items-center gap-1.5">
          <span className={cn("size-3 rounded-[3px]", LEVEL_CLASS[level])} aria-hidden="true" />
          {t(`track.levels.${level}`)}
        </li>
      ))}
    </ul>
  );
};

const UnitCard = ({ unit, n, next, onPractise, busy }) => {
  const { t } = useTranslation("prep");
  return (
    <button
      type="button"
      onClick={() => onPractise(unit.id)}
      disabled={busy}
      aria-label={t("track.practiseUnit", { unit: unit.title })}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl border bg-surface p-4 text-left transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40 disabled:cursor-wait",
        next ? "border-2 border-primary" : "border-border"
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex items-center gap-2">
          <span className="text-xs font-semibold tabular-nums text-subtle">{t("track.unitLabel", { n })}</span>
          {next && (
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary-text">
              {t("track.upNext")}
            </span>
          )}
        </span>
        <span className="font-semibold leading-snug text-fg">{unit.title}</span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="flex gap-1">
            {unit.skills.map((skill) => (
              <span
                key={skill.id}
                title={t("track.skillLevel", { skill: skill.title, level: t(`track.levels.${skill.level}`) })}
                className={cn("size-4 rounded-[4px]", LEVEL_CLASS[skill.level])}
              />
            ))}
          </span>
          <span className="text-xs text-subtle">{t("track.masteredCount", { count: unit.mastered, total: unit.skills.length })}</span>
        </span>
        <span className="sr-only">
          {unit.skills.map((skill) => t("track.skillLevel", { skill: skill.title, level: t(`track.levels.${skill.level}`) })).join(". ")}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-subtle" aria-hidden="true" />
    </button>
  );
};

/** /prep/:track — the track home: readiness, today's goal, the next unit, mock exams, all units. */
const PrepTrackPage = () => {
  const { track: trackId } = useParams();
  const { t, i18n } = useTranslation("prep");
  const navigate = useNavigate();

  const { data: track, isPending, isError, refetch } = useQuery({
    queryKey: queryKeys.prepTrack(trackId),
    queryFn: () => prepService.getTrack(trackId),
    // Progress changes in the quiz player (answers, finished practice and mocks): always refresh
    staleTime: 0,
  });

  const practice = useMutation({
    mutationFn: (unit) => prepService.startPractice(trackId, unit),
    onSuccess: (started) => navigate(quizLink(started)),
    onError: () => toast.error(t("track.startFailed")),
  });
  const mock = useMutation({
    mutationFn: () => prepService.startMock(trackId),
    onSuccess: (started) => navigate(quizLink(started)),
    onError: () => toast.error(t("track.startFailed")),
  });
  const busy = practice.isPending || mock.isPending;

  if (isPending) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-64" />
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (isError) return <ErrorState title={t("track.error")} onRetry={refetch} />;

  const nextUnit = track.units.find((u) => u.id === track.nextUnit);
  const remaining = track.units.filter((u) => !u.skills.every((s) => PROFICIENT.has(s.level))).length;
  const goalDone = Math.min(track.answeredToday, track.dailyGoal);
  const exit = track.exam === "exit";
  // Exit exams are sat in English, so their questions are English only
  const englishOnly = i18n.language === "am" && !track.languages?.includes("am");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={exit ? "/prep/exit" : "/start"}
            className="inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t(exit ? "track.changeDepartment" : "track.change")}
          </Link>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg">{track.title}</h1>
          <p className="text-muted">{track.subtitle}</p>
        </div>
        {track.streak > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-sm font-bold text-accent-text">
            <Flame className="size-4" aria-hidden="true" />
            {t("track.streak", { count: track.streak })}
          </span>
        )}
      </div>

      {track.review === "draft" && (
        <div className="mt-4 flex gap-3 rounded-xl border border-info/30 bg-info-soft p-3.5 text-sm text-fg">
          <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
          <p>
            <strong className="font-semibold">{t("track.draftTitle")}</strong> {t(exit ? "track.draftNoteExit" : "track.draftNote")}
          </p>
        </div>
      )}
      {englishOnly && (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted">
          <Languages className="size-4 shrink-0" aria-hidden="true" />
          {t("track.englishOnly")}
        </p>
      )}

      <section aria-label={t("track.readiness")} className="mt-5 rounded-3xl bg-accent-soft p-5 sm:p-6">
        <div className="flex items-center gap-5">
          <ReadinessRing value={track.readiness} label={t("track.readinessLabel", { value: track.readiness })} />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-accent-text">{t("track.readiness")}</p>
            <p className="mt-1 text-base leading-snug text-fg">
              {!track.started
                ? t("track.notStarted")
                : remaining > 0
                  ? t("track.remaining", { count: remaining })
                  : t("track.allProficient")}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex justify-between text-sm">
            <span className="text-muted">{t("track.todayGoal")}</span>
            <span className="font-semibold tabular-nums text-fg">{t("track.todayValue", { done: goalDone, goal: track.dailyGoal })}</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-accent/20">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(goalDone / track.dailyGoal) * 100}%` }} />
          </div>
        </div>

        <Button
          size="lg"
          className="mt-5 w-full"
          rightIcon={ArrowRight}
          loading={practice.isPending && !practice.variables}
          disabled={busy}
          onClick={() => practice.mutate(undefined)}
        >
          {nextUnit
            ? t(track.started ? "track.continue" : "track.start", { unit: nextUnit.title })
            : t("track.practiseAgain")}
        </Button>
      </section>

      <section aria-label={t("track.mock.title")} className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl bg-fg p-4 text-bg sm:flex-nowrap">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-bg/10">
          <Timer className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-extrabold">{t("track.mock.title")}</p>
          <p className="text-sm opacity-80">
            {t("track.mock.body", { questions: track.mock.questions, minutes: track.mock.minutes })}
            {track.mock.passMark != null && <> {t("track.mock.passMark", { passMark: track.mock.passMark })}</>}
            {track.mock.lastScore != null && <> {t("track.mock.last", { score: track.mock.lastScore })}</>}
          </p>
          {track.mock.last && !track.mock.inProgress && (
            <Link to={`/quizzes/${track.mock.last.quizId}/results?attempt=${track.mock.last.attemptId}`} className="mt-1 inline-block text-sm font-semibold text-bg underline underline-offset-4">
              {t("track.mock.results")}
            </Link>
          )}
        </div>
        <Button
          variant="secondary"
          leftIcon={track.mock.inProgress ? RotateCcw : Play}
          loading={mock.isPending}
          disabled={busy}
          onClick={() => mock.mutate()}
        >
          {t(track.mock.inProgress ? "track.mock.resume" : "track.mock.start")}
        </Button>
      </section>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-xl font-extrabold text-fg">{t("track.unitsTitle")}</h2>
        <Legend />
      </div>
      <ol className="mt-3 space-y-2.5">
        {track.units.map((unit, i) => (
          <li key={unit.id}>
            <UnitCard
              unit={unit}
              n={i + 1}
              next={unit.id === track.nextUnit}
              busy={busy}
              onPractise={(id) => practice.mutate(id)}
            />
          </li>
        ))}
      </ol>
    </div>
  );
};

export default PrepTrackPage;
