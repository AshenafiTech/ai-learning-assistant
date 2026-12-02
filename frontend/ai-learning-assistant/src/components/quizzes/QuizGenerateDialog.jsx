import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, Check, Crosshair, FileText, Sparkles } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button, Dialog, Field } from "../ui";
import { DIFFICULTIES, QUESTION_COUNTS, QUESTION_TYPES, QUICK_QUIZ } from "./quizUtils";

const FOCUS_OPTIONS = [
  { id: "all", icon: FileText },
  { id: "weak", icon: Crosshair },
];

/** A radio or checkbox styled as a selectable chip/card (the native input keeps keyboard and screen readers working). */
const Choice = ({ type = "radio", name, checked, onChange, disabled, className, children }) => (
  <label
    className={cn(
      "relative flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
      "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
      checked
        ? "border-primary bg-primary-soft text-primary-text"
        : "border-border bg-surface text-fg hover:border-border-strong hover:bg-surface-2",
      disabled && "pointer-events-none opacity-60",
      className
    )}
  >
    <input type={type} name={name} checked={checked} onChange={onChange} disabled={disabled} className="sr-only" />
    {children}
  </label>
);

const Group = ({ legend, hint, children }) => (
  <fieldset className="space-y-2">
    <legend className="mb-2 text-sm font-medium text-fg">{legend}</legend>
    {children}
    {hint && <p className="text-xs text-subtle">{hint}</p>}
  </fieldset>
);

/**
 * Quiz options: number of questions, types, difficulty, an optional topic and the focus
 * (whole document or the student's weak spots). `error` is the API's message from the last try.
 */
const QuizGenerateDialog = ({ open, onClose, onGenerate, onEdit, generating, error }) => {
  const { t } = useTranslation("quizzes");
  const [count, setCountState] = useState(QUICK_QUIZ.numQuestions);
  const [types, setTypesState] = useState(QUICK_QUIZ.types);
  const [difficulty, setDifficultyState] = useState(QUICK_QUIZ.difficulty);
  const [topic, setTopicState] = useState("");
  const [focus, setFocusState] = useState(QUICK_QUIZ.focus);

  // Any change makes the last error (e.g. "No weak spots yet") out of date
  const edited = (setter) => (value) => {
    setter(value);
    onEdit?.();
  };
  const setCount = edited(setCountState);
  const setTypes = edited(setTypesState);
  const setDifficulty = edited(setDifficultyState);
  const setTopic = edited(setTopicState);
  const setFocus = edited(setFocusState);

  const toggleType = (type) =>
    setTypes((prev) => {
      if (prev.includes(type)) return prev.length > 1 ? prev.filter((x) => x !== type) : prev; // keep at least one
      return QUESTION_TYPES.filter((x) => x === type || prev.includes(x));
    });

  const submit = (e) => {
    e.preventDefault();
    if (!types.length || generating) return;
    onGenerate({ numQuestions: count, types, difficulty, topic: topic.trim() || undefined, focus });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("generate.title")}
      description={t("generate.description")}
      dismissible={!generating}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={generating}>
            {t("common:actions.cancel")}
          </Button>
          <Button type="submit" form="generate-quiz-form" loading={generating} leftIcon={Sparkles}>
            {generating ? t("generate.generating") : t("generate.submit", { count })}
          </Button>
        </>
      }
    >
      <form id="generate-quiz-form" onSubmit={submit} className="space-y-6">
        <Group legend={t("generate.count")}>
          <div className="grid grid-cols-4 gap-2">
            {QUESTION_COUNTS.map((n) => (
              <Choice
                key={n}
                name="quiz-count"
                checked={count === n}
                onChange={() => setCount(n)}
                disabled={generating}
                className="justify-center tabular-nums"
              >
                {n}
              </Choice>
            ))}
          </div>
        </Group>

        <Group legend={t("generate.types")} hint={types.includes("short") ? t("generate.shortHint") : t("generate.typesHint")}>
          <div className="grid gap-2 sm:grid-cols-3">
            {QUESTION_TYPES.map((type) => {
              const checked = types.includes(type);
              return (
                <Choice
                  key={type}
                  type="checkbox"
                  name="quiz-types"
                  checked={checked}
                  onChange={() => toggleType(type)}
                  disabled={generating}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border",
                      checked ? "border-primary bg-primary text-primary-fg" : "border-border-strong"
                    )}
                  >
                    {checked && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  {t(`types.${type}`)}
                </Choice>
              );
            })}
          </div>
        </Group>

        <Group legend={t("generate.difficulty")}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DIFFICULTIES.map((level) => (
              <Choice
                key={level}
                name="quiz-difficulty"
                checked={difficulty === level}
                onChange={() => setDifficulty(level)}
                disabled={generating}
                className="justify-center"
              >
                {t(`difficulty.${level}`)}
              </Choice>
            ))}
          </div>
        </Group>

        <Field
          label={t("generate.topic")}
          hint={t("generate.topicHint")}
          placeholder={t("generate.topicPlaceholder")}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={200}
          disabled={generating}
        />

        <Group legend={t("generate.focus")}>
          <div className="grid gap-2 sm:grid-cols-2">
            {FOCUS_OPTIONS.map(({ id, icon: Icon }) => (
              <Choice
                key={id}
                name="quiz-focus"
                checked={focus === id}
                onChange={() => setFocus(id)}
                disabled={generating}
                className="items-start p-3"
              >
                <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block">{t(`generate.focusOptions.${id}.label`)}</span>
                  <span className="mt-0.5 block text-xs font-normal text-muted">
                    {t(`generate.focusOptions.${id}.description`)}
                  </span>
                </span>
              </Choice>
            ))}
          </div>
        </Group>

        {error && (
          <div role="alert" className="flex gap-2.5 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        <p className="text-xs text-subtle">{t("generate.cost")}</p>
      </form>
    </Dialog>
  );
};

export default QuizGenerateDialog;
