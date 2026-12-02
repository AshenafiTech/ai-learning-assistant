import React from "react";
import { Link } from "react-router-dom";
import { Award, BarChart2, ListChecks, Play, Trash2 } from "lucide-react";
import { formatDate } from "../../lib/format";
import { Badge, Button, Card, Menu } from "../ui";

const scoreTone = (score) => (score >= 80 ? "success" : score >= 50 ? "warning" : "danger");

const QuizCard = ({ quiz, onDelete }) => {
  const id = quiz?._id || quiz?.id;
  const completed = Boolean(quiz?.completedAt);
  const questionCount = quiz?.totalQuestions || quiz?.questions?.length || 0;
  const title = quiz?.title || `Quiz from ${formatDate(quiz?.createdAt)}`;

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        {completed ? (
          <Badge tone={scoreTone(quiz?.score ?? 0)} icon={Award}>
            Score: {quiz?.score ?? 0}%
          </Badge>
        ) : (
          <Badge>Not attempted</Badge>
        )}
        {onDelete && (
          <Menu
            label={`Actions for ${title}`}
            items={[{ label: "Delete quiz", icon: Trash2, tone: "danger", onClick: () => onDelete(id) }]}
          />
        )}
      </div>

      <div className="mt-3 flex-1">
        <h3 className="line-clamp-2 font-semibold text-fg" title={title}>
          {title}
        </h3>
        <p className="mt-1 text-xs text-subtle">Created {formatDate(quiz?.createdAt) || "—"}</p>
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted">
          <ListChecks className="size-4" aria-hidden="true" />
          {questionCount} {questionCount === 1 ? "question" : "questions"}
        </p>
      </div>

      <div className="mt-4 border-t border-border pt-4">
        {completed ? (
          <Button as={Link} to={`/quizzes/${id}/results`} variant="secondary" leftIcon={BarChart2} fullWidth>
            View Results
          </Button>
        ) : (
          <Button as={Link} to={`/quizzes/${id}`} leftIcon={Play} fullWidth>
            Start Quiz
          </Button>
        )}
      </div>
    </Card>
  );
};

export default QuizCard;
