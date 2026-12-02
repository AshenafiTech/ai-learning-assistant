import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BarChart3, Clock, Crosshair, Play, RotateCcw, Trash2, Trophy } from "lucide-react";
import { formatDate } from "../../lib/format";
import { Badge, Button, Card, Menu } from "../ui";
import { questionCountOf, quizIdOf, quizTypesOf, scoreTone } from "./quizUtils";

/** Best score, "In progress" or "Not started". */
export const QuizStatus = ({ quiz }) => {
  const { t } = useTranslation("quizzes");
  const total = questionCountOf(quiz);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {quiz.inProgress && (
        <Badge tone="info" icon={Clock}>
          {t("card.inProgress", { answered: quiz.inProgress.answered || 0, total })}
        </Badge>
      )}
      {quiz.bestScore != null ? (
        <Badge tone={scoreTone(quiz.bestScore)} icon={Trophy}>
          {t("card.best", { score: quiz.bestScore })}
        </Badge>
      ) : (
        !quiz.inProgress && <Badge>{t("card.notStarted")}</Badge>
      )}
    </span>
  );
};

/** "10 questions · Multiple choice, True/false · Hard · “Topic”". */
export const QuizMeta = ({ quiz, className }) => {
  const { t } = useTranslation("quizzes");
  const settings = quiz.settings || {};
  const parts = [
    t("card.questions", { count: questionCountOf(quiz) }),
    quizTypesOf(quiz)
      .map((type) => t(`types.${type}`))
      .join(", "),
    settings.difficulty && settings.difficulty !== "mixed" ? t(`difficulty.${settings.difficulty}`) : null,
    settings.topic ? t("card.topic", { topic: settings.topic }) : null,
  ].filter(Boolean);
  return (
    <p className={className}>
      {parts.join(" · ")}
      {settings.focus === "weak" && (
        <span className="ml-1.5 inline-flex items-center gap-1 align-middle text-xs font-medium text-accent-text">
          <Crosshair className="size-3.5" aria-hidden="true" />
          {t("card.weakSpots")}
        </span>
      )}
    </p>
  );
};

/** Resume (straight back into the unfinished attempt), Start or Retake, plus Results once completed. */
export const QuizActions = ({ quiz, size = "md", fullWidth = false }) => {
  const { t } = useTranslation("quizzes");
  const id = quizIdOf(quiz);
  const completed = (quiz.attemptCount || 0) > 0;
  const primary = quiz.inProgress
    ? { label: t("card.resume"), icon: Play, to: `/quizzes/${id}?attempt=${quiz.inProgress.attemptId}` }
    : completed
    ? { label: t("card.retake"), icon: RotateCcw, to: `/quizzes/${id}` }
    : { label: t("card.start"), icon: Play, to: `/quizzes/${id}` };
  return (
    <div className={fullWidth ? "grid grid-cols-2 gap-2" : "flex items-center gap-2"}>
      <Button
        as={Link}
        to={primary.to}
        size={size}
        leftIcon={primary.icon}
        className={fullWidth && !completed ? "col-span-2" : undefined}
        aria-label={`${primary.label}: ${quiz.title}`}
      >
        {primary.label}
      </Button>
      {completed && (
        <Button
          as={Link}
          to={`/quizzes/${id}/results`}
          variant="secondary"
          size={size}
          leftIcon={BarChart3}
          aria-label={`${t("card.results")}: ${quiz.title}`}
        >
          {t("card.results")}
        </Button>
      )}
    </div>
  );
};

/** A quiz in the document's "Practice Quizzes" tab. */
const QuizCard = ({ quiz, onDelete }) => {
  const { t } = useTranslation("quizzes");
  const title = quiz?.title || t("card.untitled", { date: formatDate(quiz?.createdAt) });
  const attempts = quiz.attemptCount || 0;

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <QuizStatus quiz={quiz} />
        {onDelete && (
          <Menu
            label={t("card.menuLabel", { title })}
            items={[{ label: t("card.delete"), icon: Trash2, tone: "danger", onClick: () => onDelete(quiz) }]}
          />
        )}
      </div>

      <div className="mt-3 flex-1">
        <h3 className="line-clamp-2 font-semibold text-fg" title={title}>
          {title}
        </h3>
        <QuizMeta quiz={quiz} className="mt-1.5 text-sm text-muted" />
        <p className="mt-2 text-xs text-subtle">
          {attempts ? t("card.attempts", { count: attempts }) : t("card.created", { date: formatDate(quiz.createdAt) })}
        </p>
      </div>

      <div className="mt-4 border-t border-border pt-4">
        <QuizActions quiz={quiz} fullWidth />
      </div>
    </Card>
  );
};

export default QuizCard;
