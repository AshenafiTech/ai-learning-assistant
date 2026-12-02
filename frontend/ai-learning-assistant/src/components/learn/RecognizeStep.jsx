import React, { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import { cn } from "../../lib/cn";
import { ContinueBar, Feedback, PromptCard } from "./LearnParts";
import { isFromControl, isPlainKey, useKeydown } from "./useKeydown";
import { ADVANCE_MS } from "./learnSession";

/** A re-asked question shows its options in a different order. */
const rotate = (list, by) => list.map((_, i) => list[(i + by) % list.length]);

/**
 * Multiple choice: the prompt and four options (1–4 or tap). A right answer moves on after a
 * moment (Enter skips the wait); a wrong one shows the right option and waits for Continue.
 */
const RecognizeStep = ({ item, reverse, onCommit, announce }) => {
  const { t } = useTranslation("learn");
  const promptId = useId();
  const [picked, setPicked] = useState(null);
  const headingRef = useRef(null);
  const continueRef = useRef(null);
  const timer = useRef(0);
  const committed = useRef(false);

  const options = rotate(item.options, item.misses);
  const answered = picked !== null;
  const correct = answered && options[picked] === item.target;

  const commit = (result) => {
    if (committed.current) return;
    committed.current = true;
    clearTimeout(timer.current);
    onCommit(result);
  };

  const pick = (index) => {
    if (answered || index >= options.length) return;
    const right = options[index] === item.target;
    setPicked(index);
    announce(right ? t("feedback.announceCorrect") : t("feedback.announceWrong", { answer: item.target }));
    if (right) timer.current = setTimeout(() => commit(true), ADVANCE_MS);
  };

  // New question: focus it so screen readers read it; after answering, focus Continue
  useEffect(() => {
    if (answered) continueRef.current?.focus();
    else headingRef.current?.focus({ preventScroll: true });
  }, [answered]);

  useEffect(() => {
    const pending = timer;
    return () => clearTimeout(pending.current);
  }, []);

  useKeydown((event) => {
    if (!isPlainKey(event) || event.repeat) return;
    if (!answered && /^[1-4]$/.test(event.key) && !event.target?.closest?.("input, textarea")) {
      event.preventDefault();
      pick(Number(event.key) - 1);
    } else if (answered && event.key === "Enter" && !isFromControl(event)) {
      event.preventDefault();
      commit(correct);
    }
  });

  return (
    <>
      <PromptCard item={item} stage="recognize" reverse={reverse} promptId={promptId} headingRef={headingRef}>
        <p className="mt-6 text-sm text-muted">{t(reverse ? "recognize.chooseQuestion" : "recognize.chooseAnswer")}</p>
        <div role="group" aria-labelledby={promptId} className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {options.map((option, index) => {
            const isRight = option === item.target;
            const state = !answered ? "idle" : isRight ? "right" : index === picked ? "wrong" : "other";
            return (
              <button
                key={option}
                type="button"
                onClick={() => pick(index)}
                disabled={answered}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-3.5 py-3 text-left text-sm transition-colors sm:text-base",
                  state === "idle" && "border-border bg-surface text-fg hover:border-primary/60 hover:bg-primary-soft",
                  state === "right" && "border-success bg-success-soft text-fg",
                  state === "wrong" && "border-danger bg-danger-soft text-fg",
                  state === "other" && "border-border bg-surface text-muted opacity-60"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold",
                    state === "right" ? "bg-success text-bg" : state === "wrong" ? "bg-danger text-bg" : "bg-surface-2 text-muted"
                  )}
                >
                  {state === "right" ? <Check className="size-4" /> : state === "wrong" ? <X className="size-4" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-line wrap-break-word">{option}</span>
              </button>
            );
          })}
        </div>
        {answered &&
          (correct ? (
            <Feedback tone="success" title={t("feedback.correct")} />
          ) : (
            <Feedback
              tone="danger"
              title={t("feedback.wrong")}
              rows={[{ label: t("feedback.correctAnswer"), value: item.target, strong: true }]}
              note={t("feedback.comesBack")}
            />
          ))}
      </PromptCard>
      {answered && <ContinueBar continueRef={continueRef} onContinue={() => commit(correct)} />}
    </>
  );
};

export default RecognizeStep;
