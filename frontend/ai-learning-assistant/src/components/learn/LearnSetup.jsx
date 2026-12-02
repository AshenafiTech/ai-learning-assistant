import React from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeftRight, ArrowRight, Info, Layers, MessageSquareText, Sparkles, Star } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button, Card } from "../ui";
import { FILTERS, ROUND_SIZE } from "./learnSession";

const FILTER_ICONS = { all: Layers, starred: Star, new: Sparkles };

/** One option of a radio group, drawn as a large tappable tile. */
const Choice = ({ name, checked, disabled, onSelect, icon: Icon, label, hint }) => (
  <label
    className={cn(
      "flex min-h-14 items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 transition-colors",
      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
      checked ? "border-primary bg-primary-soft" : "border-border bg-surface",
      disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      !checked && !disabled && "hover:border-border-strong"
    )}
  >
    <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onSelect} className="sr-only" />
    <Icon className={cn("size-5 shrink-0", checked ? "text-primary-text" : "text-subtle")} aria-hidden="true" />
    <span className="min-w-0">
      <span className={cn("block text-sm font-semibold", checked ? "text-primary-text" : "text-fg")}>{label}</span>
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </span>
  </label>
);

/**
 * Before a session: which cards (all / starred / not yet studied) and which side to answer with.
 * `counts` maps each filter to its number of cards; `filter` is the effective (non-empty) one.
 */
const LearnSetup = ({ counts, filter, reverse, typeOnly, onChange, onStart }) => {
  const { t } = useTranslation("learn");
  const selected = counts[filter] || 0;

  return (
    <Card className="p-5 sm:p-7">
      <p className="text-sm leading-relaxed text-muted">{t("setup.intro")}</p>

      <fieldset className="mt-6">
        <legend className="mb-2.5 text-sm font-semibold text-fg">{t("setup.cards")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {FILTERS.map((key) => (
            <Choice
              key={key}
              name="learn-cards"
              checked={filter === key}
              disabled={!counts[key]}
              onSelect={() => onChange({ filter: key })}
              icon={FILTER_ICONS[key]}
              label={t(`setup.filters.${key}`)}
              hint={t("setup.count", { count: counts[key] || 0 })}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-6">
        <legend className="mb-2.5 text-sm font-semibold text-fg">{t("setup.answerWith")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <Choice
            name="learn-direction"
            checked={!reverse}
            onSelect={() => onChange({ reverse: false })}
            icon={MessageSquareText}
            label={t("setup.direction.answer")}
            hint={t("setup.direction.answerHint")}
          />
          <Choice
            name="learn-direction"
            checked={reverse}
            onSelect={() => onChange({ reverse: true })}
            icon={ArrowLeftRight}
            label={t("setup.direction.question")}
            hint={t("setup.direction.questionHint")}
          />
        </div>
      </fieldset>

      {typeOnly && (
        <p className="mt-5 flex gap-2 rounded-lg bg-info-soft px-3 py-2.5 text-sm text-info">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t("setup.typeOnly")}
        </p>
      )}

      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-center text-xs text-subtle sm:text-left">
          {selected ? (
            <>
              {t("setup.count", { count: selected })}
              <span aria-hidden="true"> · </span>
              {t("setup.rounds", { count: ROUND_SIZE })}
            </>
          ) : (
            t("setup.nothingSelected")
          )}
        </p>
        <Button size="lg" rightIcon={ArrowRight} onClick={onStart} disabled={!selected} className="sm:min-w-44">
          {t("setup.start")}
        </Button>
      </div>
    </Card>
  );
};

export default LearnSetup;
