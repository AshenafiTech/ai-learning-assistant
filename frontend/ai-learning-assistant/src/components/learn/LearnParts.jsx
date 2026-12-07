import React from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, CircleHelp, ListChecks, PencilLine, RotateCcw, X, XCircle } from "lucide-react";
import { cn } from "../../lib/cn";
import { Badge, Button, Card, Progress } from "../ui";
import { QuestionImage } from "../prep/RoadSign";

/** Session header: deck title, round, learned / total, the round's progress bar and Exit. */
export const LearnProgress = ({ title, round, learned, total, roundDone, roundTotal, onExit }) => {
  const { t } = useTranslation("learn");
  return (
    <div className="mb-4">
      <div className="mb-2.5 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-fg" title={title}>
            {title}
          </h1>
          <p className="text-xs tabular-nums text-muted">
            {t("progress.round", { n: round })}
            <span aria-hidden="true"> · </span>
            <span className="font-medium text-success">{t("progress.learned", { learned, total })}</span>
          </p>
        </div>
        <Button variant="ghost" size="icon" aria-label={t("progress.exit")} title={t("progress.exit")} onClick={onExit}>
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>
      <Progress value={roundDone} max={roundTotal} label={t("progress.roundLabel")} />
    </div>
  );
};

/** The card being asked: stage badge, "Again" when it was missed before, and the prompt. */
export const PromptCard = ({ item, stage, reverse, promptId, headingRef, children }) => {
  const { t } = useTranslation("learn");
  const recognize = stage === "recognize";
  return (
    <Card className="p-5 sm:p-7 animate-in fade-in-0 duration-200 motion-reduce:animate-none">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone="primary" icon={recognize ? ListChecks : PencilLine}>
          {t(`stage.${stage}`)}
        </Badge>
        {item.misses > 0 && (
          <Badge tone="warning" icon={RotateCcw}>
            {t("again")}
          </Badge>
        )}
      </div>
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">
        {t(reverse ? "prompt.answer" : "prompt.question")}
      </p>
      {item.image && <QuestionImage name={item.image} size={120} className="mt-3 py-4" />}
      <h2
        id={promptId}
        ref={headingRef}
        tabIndex={-1}
        className="mt-2 whitespace-pre-line text-lg font-medium leading-relaxed text-fg outline-none wrap-break-word sm:text-xl"
      >
        {item.prompt}
      </h2>
      {children}
    </Card>
  );
};

const FEEDBACK_TONES = {
  success: { box: "border-success/30 bg-success-soft", title: "text-success", icon: CheckCircle2 },
  danger: { box: "border-danger/30 bg-danger-soft", title: "text-danger", icon: XCircle },
  neutral: { box: "border-border bg-surface-2", title: "text-fg", icon: CircleHelp },
};

/** Right/wrong panel shown after an answer: a title, answer rows and an optional note. */
export const Feedback = ({ tone, title, rows = [], note }) => {
  const style = FEEDBACK_TONES[tone];
  const Icon = style.icon;
  return (
    <div
      className={cn(
        "mt-5 rounded-xl border p-4 animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none",
        style.box
      )}
    >
      <p className={cn("flex items-center gap-2 font-semibold", style.title)}>
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        {title}
      </p>
      {rows.length > 0 && (
        <dl className="mt-3 space-y-2.5">
          {rows.map(({ label, value, strong }) => (
            <div key={label}>
              <dt className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</dt>
              <dd className={cn("mt-0.5 whitespace-pre-line wrap-break-word", strong ? "font-medium text-fg" : "text-muted")}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p className="mt-3 text-xs text-muted">{note}</p>}
    </div>
  );
};

/** Continue (Enter), with an optional secondary action beside it. */
export const ContinueBar = ({ onContinue, continueRef, secondary }) => {
  const { t } = useTranslation("learn");
  return (
    <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      {secondary}
      <Button ref={continueRef} size="lg" onClick={onContinue} className="sm:min-w-40">
        {t("feedback.continue")}
        <kbd className="ml-1 rounded border border-current/40 px-1.5 text-xs font-normal opacity-80 max-sm:hidden">{t("enterKey")}</kbd>
      </Button>
    </div>
  );
};
