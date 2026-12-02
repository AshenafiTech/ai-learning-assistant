import React, { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ThumbsUp } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button } from "../ui";
import { checkAnswer, normalizeAnswer } from "./answerCheck";
import { ADVANCE_MS } from "./learnSession";
import { ContinueBar, Feedback, PromptCard } from "./LearnParts";
import { isFromControl, isPlainKey, useKeydown } from "./useKeydown";

/**
 * Typed recall. A right answer that matches the card moves on after a moment; one accepted
 * despite differences shows the card's wording to compare. A wrong answer shows the right one
 * and offers "I was right" (count it as correct) or Continue (it comes back later).
 */
const RecallStep = ({ item, reverse, onCommit, announce }) => {
  const { t } = useTranslation("learn");
  const promptId = useId();
  const inputId = useId();
  const [value, setValue] = useState("");
  const [result, setResult] = useState(null); // { correct, exact, skipped }
  const inputRef = useRef(null);
  const continueRef = useRef(null);
  const timer = useRef(0);
  const committed = useRef(false);

  const commit = (correct) => {
    if (committed.current) return;
    committed.current = true;
    clearTimeout(timer.current);
    onCommit(correct);
  };

  const check = (event) => {
    event?.preventDefault();
    if (result) return commit(result.correct);
    const typed = value.trim();
    if (!typed) return inputRef.current?.focus();
    const verdict = checkAnswer(typed, item.target);
    setResult(verdict);
    if (!verdict.correct) announce(t("feedback.announceWrong", { answer: item.target }));
    else if (verdict.exact) announce(t("feedback.announceCorrect"));
    else announce(t("feedback.announceClose", { answer: item.target }));
    if (verdict.correct && verdict.exact) timer.current = setTimeout(() => commit(true), ADVANCE_MS);
  };

  const skip = () => {
    if (result) return;
    setResult({ correct: false, exact: false, skipped: true });
    announce(t("feedback.announceSkipped", { answer: item.target }));
  };

  const override = () => {
    announce(t("feedback.announceOverride"));
    commit(true);
  };

  useEffect(() => {
    if (result) continueRef.current?.focus();
    else inputRef.current?.focus({ preventScroll: true });
  }, [result]);

  useEffect(() => {
    const pending = timer;
    return () => clearTimeout(pending.current);
  }, []);

  useKeydown((event) => {
    if (result && event.key === "Enter" && isPlainKey(event) && !event.repeat && !isFromControl(event)) {
      event.preventDefault();
      commit(result.correct);
    }
  });

  // Show the card's wording when it differs from what was typed (not for case/punctuation only)
  const differs = result && normalizeAnswer(value) !== normalizeAnswer(item.target);

  let feedback = null;
  if (result?.skipped) {
    feedback = (
      <Feedback
        tone="neutral"
        title={t("feedback.skipped")}
        rows={[{ label: t("feedback.correctAnswer"), value: item.target, strong: true }]}
        note={t("feedback.comesBack")}
      />
    );
  } else if (result?.correct) {
    feedback = (
      <Feedback
        tone="success"
        title={t(differs && !result.exact ? "feedback.correctClose" : "feedback.correct")}
        rows={
          differs && !result.exact
            ? [
                { label: t("feedback.yourAnswer"), value: value.trim() },
                { label: t("feedback.cardAnswer"), value: item.target, strong: true },
              ]
            : []
        }
      />
    );
  } else if (result) {
    feedback = (
      <Feedback
        tone="danger"
        title={t("feedback.wrong")}
        rows={[
          { label: t("feedback.yourAnswer"), value: value.trim() },
          { label: t("feedback.correctAnswer"), value: item.target, strong: true },
        ]}
        note={t("feedback.comesBack")}
      />
    );
  }

  return (
    <>
      <PromptCard item={item} stage="recall" reverse={reverse} promptId={promptId}>
        <form onSubmit={check} className="mt-6" noValidate>
          <label htmlFor={inputId} className="block text-sm font-medium text-fg">
            {t(reverse ? "recall.labelQuestion" : "recall.labelAnswer")}
          </label>
          <input
            id={inputId}
            ref={inputRef}
            type="text"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            readOnly={Boolean(result)}
            placeholder={t(reverse ? "recall.placeholderQuestion" : "recall.placeholderAnswer")}
            aria-describedby={promptId}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            // 16px text stops iOS from zooming into the field
            className={cn(
              "mt-1.5 h-12 w-full rounded-lg border bg-surface px-3.5 text-base text-fg shadow-xs placeholder:text-subtle",
              "transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-3",
              !result && "border-border hover:border-border-strong focus:border-primary focus:ring-primary/20",
              result && "bg-surface-2",
              result?.correct && "border-success focus:ring-success/20",
              result && !result.correct && (result.skipped ? "border-border" : "border-danger focus:ring-danger/20")
            )}
          />
          {!result && (
            <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" size="lg" onClick={skip}>
                {t("recall.dontKnow")}
              </Button>
              <Button type="submit" size="lg" leftIcon={Check} disabled={!value.trim()} className="sm:min-w-40">
                {t("recall.check")}
              </Button>
            </div>
          )}
        </form>
        {feedback}
      </PromptCard>
      {result && (
        <ContinueBar
          continueRef={continueRef}
          onContinue={() => commit(result.correct)}
          secondary={
            !result.correct && !result.skipped ? (
              <Button variant="secondary" size="lg" leftIcon={ThumbsUp} onClick={override}>
                {t("feedback.iWasRight")}
              </Button>
            ) : null
          }
        />
      )}
    </>
  );
};

export default RecallStep;
