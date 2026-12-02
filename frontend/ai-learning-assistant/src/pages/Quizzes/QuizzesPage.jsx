import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ListChecks, Play, BarChart3, Trash2, FileText } from "lucide-react";

import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { formatDate } from "../../lib/format";
import { cn } from "../../lib/cn";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Menu,
  PageHeader,
  Skeleton,
} from "../../components/ui";

const FILTERS = ["all", "todo", "completed"];

const scoreTone = (score) => (score >= 70 ? "success" : score >= 40 ? "warning" : "danger");

const QuizRow = ({ quiz, onDelete }) => {
  const { t } = useTranslation("quizzes");
  const done = Boolean(quiz.completedAt);
  const doc = quiz.documentId && typeof quiz.documentId === "object" ? quiz.documentId : null;
  const questionCount = quiz.totalQuestions || quiz.questions?.length || 0;

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-fg">{quiz.title}</h3>
          {done ? (
            <Badge tone={scoreTone(quiz.score)}>{t("row.score", { score: quiz.score })}</Badge>
          ) : (
            <Badge>{t("row.notStarted")}</Badge>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-subtle">
          {doc ? (
            <Link
              to={`/documents/${doc._id}?tab=quizzes`}
              className="inline-flex max-w-full items-center gap-1 truncate text-muted hover:text-primary-text"
            >
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{doc.title}</span>
            </Link>
          ) : (
            <span>{t("row.deletedDocument")}</span>
          )}
          <span aria-hidden="true">·</span>
          <span>{t("row.questions", { count: questionCount })}</span>
          <span aria-hidden="true">·</span>
          <span>
            {done
              ? t("row.completed", { date: formatDate(quiz.completedAt) })
              : t("row.created", { date: formatDate(quiz.createdAt) })}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {done ? (
          <Button as={Link} to={`/quizzes/${quiz._id}/results`} variant="secondary" size="sm" leftIcon={BarChart3}>
            {t("row.viewResults")}
          </Button>
        ) : (
          <Button as={Link} to={`/quizzes/${quiz._id}`} size="sm" leftIcon={Play}>
            {t("row.start")}
          </Button>
        )}
        <Menu
          label={t("row.menuLabel", { title: quiz.title })}
          items={[
            doc && { label: t("row.openDocument"), icon: FileText, to: `/documents/${doc._id}?tab=quizzes` },
            doc && "divider",
            { label: t("common:actions.delete"), icon: Trash2, tone: "danger", onClick: () => onDelete(quiz) },
          ]}
        />
      </div>
    </li>
  );
};

const QuizzesPage = () => {
  const { t } = useTranslation("quizzes");
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [toDelete, setToDelete] = useState(null);

  const filterParam = searchParams.get("filter");
  const filter = FILTERS.includes(filterParam) ? filterParam : "all";
  const setFilter = (value) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === "all") next.delete("filter");
        else next.set("filter", value);
        return next;
      },
      { replace: true }
    );
  };

  const { data: quizzes = [], isPending, isError, error, refetch } = useQuery({
    queryKey: queryKeys.quizzes,
    queryFn: quizService.getAllQuizzes,
    select: (body) => (Array.isArray(body?.data) ? body.data : []),
  });

  const deleteMutation = useMutation({
    mutationFn: (quiz) => quizService.deleteQuiz(quiz._id),
    onSuccess: () => {
      toast.success(t("delete.success"));
      setToDelete(null);
      for (const key of [queryKeys.quizzes, queryKeys.dashboard, queryKeys.documents]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => toast.error(err?.message || t("common:errors.generic")),
  });

  const counts = {
    all: quizzes.length,
    todo: quizzes.filter((q) => !q.completedAt).length,
    completed: quizzes.filter((q) => q.completedAt).length,
  };
  const visible = quizzes.filter((q) =>
    filter === "all" ? true : filter === "completed" ? Boolean(q.completedAt) : !q.completedAt
  );

  let content;
  if (isPending) {
    content = (
      <div className="space-y-3" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    );
  } else if (isError) {
    content = <ErrorState title={t("error")} message={error?.message} onRetry={() => refetch()} />;
  } else if (quizzes.length === 0) {
    content = (
      <EmptyState
        icon={ListChecks}
        title={t("empty.title")}
        description={t("empty.description")}
        action={
          <Button as={Link} to="/documents" leftIcon={FileText}>
            {t("empty.action")}
          </Button>
        }
      />
    );
  } else {
    content = (
      <>
        <div
          role="group"
          aria-label={t("filters.label")}
          className="mb-4 inline-flex rounded-lg border border-border bg-surface-2 p-1"
        >
          {FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                filter === value ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
              )}
            >
              {t(`filters.${value}`)}
              <span className="tabular-nums text-xs text-subtle">{counts[value]}</span>
            </button>
          ))}
        </div>
        {visible.length ? (
          <Card>
            <ul className="divide-y divide-border">
              {visible.map((quiz) => (
                <QuizRow key={quiz._id} quiz={quiz} onDelete={setToDelete} />
              ))}
            </ul>
          </Card>
        ) : (
          <p className="rounded-xl border border-dashed border-border-strong bg-surface px-6 py-10 text-center text-sm text-muted">
            {t(`emptyFilter.${filter}`)}
          </p>
        )}
      </>
    );
  }

  return (
    <div>
      <PageHeader title={t("title")} description={t("description")} />
      {content}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => !deleteMutation.isPending && setToDelete(null)}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
        loading={deleteMutation.isPending}
        title={t("delete.title")}
        description={t("delete.description", { title: toDelete?.title || "" })}
        confirmLabel={t("delete.confirm")}
      />
    </div>
  );
};

export default QuizzesPage;
