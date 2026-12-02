import React, { useId } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, XCircle } from "lucide-react";
import { cn } from "../../lib/cn";
import { GRADE_TONE } from "./quizUtils";

const LETTERS = "ABCDEFGH";
const MAX_CHARS = 2000;

const TILE = {
  idle: "border-border bg-surface hover:border-border-strong hover:bg-surface-2",
  selected: "border-primary bg-primary-soft",
  correct: "border-success/60 bg-success-soft",
  wrong: "border-danger/60 bg-danger-soft",
  dim: "border-border bg-surface opacity-60",
};

const MARK = {
  idle: "border-border-strong text-muted",
  selected: "border-primary bg-primary text-primary-fg",
  correct: "border-success bg-success text-surface",
  wrong: "border-danger bg-danger text-surface",
  dim: "border-border-strong text-subtle",
};

const SHORT_TONE = {
  success: "border-success/60 bg-success-soft",
  warning: "border-warning/60 bg-warning-soft",
  danger: "border-danger/60 bg-danger-soft",
};

const tileState = (option, { value, revealed, correctAnswer, response }) => {
  if (revealed) {
    if (option === correctAnswer) return "correct";
    if (option === response) return "wrong";
    return "dim";
  }
  return option === value ? "selected" : "idle";
};

/**
 * The answer controls for one question. Choices are native radios styled as tiles (arrow keys and
 * screen readers work as usual); the page adds 1–4 shortcuts.
 * - `revealed`: the correct answer is known (graded practice answer) and is shown on the tiles.
 * - `locked`: the answer can't change (graded, or being checked/submitted).
 */
const QuestionInput = ({
  question,
  value,
  onChange,
  onBlur,
  onSubmitShortcut,
  locked = false,
  revealed = false,
  answer,
  labelledBy,
}) => {
  const { t } = useTranslation("quizzes");
  const name = useId();
  const options = question.options || [];

  if (question.type === "short") {
    if (revealed) {
      return (
        <div className={cn("rounded-xl border p-4", SHORT_TONE[GRADE_TONE[answer?.grade]] || "border-border bg-surface-2")}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-subtle">{t("take.yourAnswer")}</p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">{answer?.response}</p>
        </div>
      );
    }
    const length = value?.length || 0;
    return (
      <div>
        <label htmlFor={name} className="sr-only">
          {t("take.yourAnswer")}
        </label>
        <textarea
          id={name}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              onSubmitShortcut?.();
            }
          }}
          readOnly={locked}
          maxLength={MAX_CHARS}
          rows={5}
          placeholder={t("take.shortPlaceholder")}
          aria-describedby={`${name}-hint`}
          className={cn(
            "w-full rounded-xl border border-border bg-surface px-3.5 py-3 text-base leading-relaxed text-fg shadow-xs sm:text-sm",
            "placeholder:text-subtle transition-[border-color,box-shadow] duration-150 hover:border-border-strong",
            "focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20 read-only:opacity-70"
          )}
        />
        <p id={`${name}-hint`} className="mt-1.5 flex justify-between gap-3 text-xs text-subtle">
          <span>{t("take.shortHint")}</span>
          {length > MAX_CHARS * 0.9 && (
            <span className="tabular-nums">{t("take.charCount", { count: length, max: MAX_CHARS })}</span>
          )}
        </p>
      </div>
    );
  }

  const trueFalse = question.type === "truefalse";
  const context = { value, revealed, correctAnswer: question.correctAnswer, response: answer?.response };

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className={trueFalse ? "grid grid-cols-2 gap-3" : "space-y-2.5"}>
      {options.map((option, idx) => {
        const state = tileState(option, context);
        const checked = revealed ? option === answer?.response : option === value;
        return (
          <label
            key={`${idx}-${option}`}
            className={cn(
              "relative flex cursor-pointer rounded-xl border-2 transition-colors",
              "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
              trueFalse
                ? "min-h-24 flex-col items-center justify-center gap-1 p-4 text-center sm:min-h-28"
                : "min-h-14 items-center gap-3 px-4 py-3",
              locked && "cursor-default",
              TILE[state]
            )}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={checked}
              onChange={() => !locked && onChange(option)}
              disabled={locked && !checked}
              aria-keyshortcuts={String(idx + 1)}
              className="sr-only"
            />
            {trueFalse ? (
              <>
                <kbd className="absolute left-2.5 top-2 font-sans text-xs text-subtle max-sm:hidden" aria-hidden="true">
                  {idx + 1}
                </kbd>
                <span className="text-lg font-semibold text-fg">{option}</span>
              </>
            ) : (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    MARK[state]
                  )}
                >
                  {LETTERS[idx] || idx + 1}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium leading-snug text-fg sm:text-base">{option}</span>
              </>
            )}
            {state === "correct" && (
              <CheckCircle2
                className={cn("size-5 shrink-0 text-success", trueFalse && "absolute right-2.5 top-2.5")}
                aria-hidden="true"
              />
            )}
            {state === "wrong" && (
              <XCircle
                className={cn("size-5 shrink-0 text-danger", trueFalse && "absolute right-2.5 top-2.5")}
                aria-hidden="true"
              />
            )}
            {revealed && (state === "correct" || state === "wrong") && (
              <span className="sr-only">
                {state === "correct" ? t("take.srCorrectOption") : t("take.srYourWrongOption")}
              </span>
            )}
          </label>
        );
      })}
    </div>
  );
};

export default QuestionInput;
