import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Brain, GraduationCap, Layers, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button, Card } from "../ui";

/** "45 sec" under a minute, else whole minutes. */
const useDuration = () => {
  const { t } = useTranslation("learn");
  return (ms) => {
    const seconds = Math.max(1, Math.round(ms / 1000));
    return seconds < 60
      ? t("summary.seconds", { count: seconds })
      : t("summary.minutes", { count: Math.round(seconds / 60) });
  };
};

const Stat = ({ label, value }) => (
  <div className="rounded-xl bg-surface-2 p-3">
    <dt className="text-xs text-subtle">{label}</dt>
    <dd className="text-xl font-semibold tabular-nums text-fg">{value}</dd>
  </div>
);

/** End of a session: what was learned, what needed a second try, and where to go next. */
const LearnSummary = ({ summary, strong, onRestart }) => {
  const { t } = useTranslation("learn");
  const formatDuration = useDuration();
  const restartRef = useRef(null);
  useEffect(() => restartRef.current?.focus({ preventScroll: true }), []);
  const { learned, missed, firstTryRate, durationMs } = summary;

  return (
    <Card className="p-6 sm:p-8 animate-in fade-in-0 duration-300 motion-reduce:animate-none">
      <div className="text-center">
        <div
          className={cn(
            "mx-auto flex size-14 items-center justify-center rounded-2xl",
            strong ? "bg-accent-soft text-accent-text" : "bg-success-soft text-success"
          )}
        >
          {strong ? <Sparkles className="size-7" aria-hidden="true" /> : <GraduationCap className="size-7" aria-hidden="true" />}
        </div>
        <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-fg">
          {t(strong ? "summary.gobezTitle" : "summary.title")}
        </h2>
        <p className="mt-1 text-muted">{t("summary.learned", { count: learned })}</p>
      </div>

      <dl className="mx-auto mt-6 grid max-w-xl grid-cols-2 gap-3 text-center sm:grid-cols-4">
        <Stat label={t("summary.learnedLabel")} value={learned} />
        <Stat label={t("summary.secondTry")} value={missed.length} />
        <Stat label={t("summary.firstTry")} value={`${Math.round(firstTryRate * 100)}%`} />
        <Stat label={t("summary.time")} value={formatDuration(durationMs)} />
      </dl>

      {missed.length > 0 && (
        <div className="mt-7">
          <h3 className="text-xs font-medium uppercase tracking-wide text-subtle">{t("summary.missedList")}</h3>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
            {missed.map((item) => (
              <li key={item.id} className="px-4 py-3">
                <p className="text-sm font-medium text-fg wrap-break-word">{item.prompt}</p>
                <p className="mt-0.5 text-sm text-muted wrap-break-word">{item.target}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-6 text-center text-xs text-subtle">{t("summary.scheduled")}</p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
        <Button size="lg" leftIcon={RotateCcw} ref={restartRef} onClick={onRestart}>
          {t("summary.learnAgain")}
        </Button>
        <Button as={Link} to="/review" size="lg" variant="secondary" leftIcon={Brain}>
          {t("summary.review")}
        </Button>
        <Button as={Link} to="/flashcards" size="lg" variant="ghost" leftIcon={Layers}>
          {t("summary.flashcards")}
        </Button>
      </div>
    </Card>
  );
};

export default LearnSummary;
