import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { ListChecks, Trash2, FileText } from "lucide-react";

import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { formatDate } from "../../lib/format";
import { cn } from "../../lib/cn";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Menu,
  PageHeader,
  Skeleton,
} from "../../components/ui";
import { QuizActions, QuizMeta, QuizStatus } from "../../components/quizzes/QuizCard";
import { quizDocumentOf } from "../../components/quizzes/quizUtils";

const FILTERS = ["all", "todo", "completed"];

const isCompleted = (quiz) => (quiz.attemptCount || 0) > 0;

const QuizRow = ({ quiz, onDelete }) => {
  const { t } = useTranslation("quizzes");
  const doc = quizDocumentOf(quiz);
  const attempts = quiz.attemptCount || 0;

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 truncate text-sm font-semibold text-fg">{quiz.title}</h3>
          <QuizStatus quiz={quiz} />
        </div>
        <QuizMeta quiz={quiz} className="mt-1 text-xs text-muted" />
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-subtle">
          {doc ? (
            <Link
              to={`/documents/${doc._id}?tab=quizzes`}
              className="inline-flex min-w-0 max-w-full items-center gap-1 text-muted hover:text-primary-text"
            >
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{doc.title}</span>
            </Link>
          ) : (
            <span>{t("row.deletedDocument")}</span>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {attempts
              ? t("card.attempts", { count: attempts })
              : t("card.created", { date: formatDate(quiz.createdAt) })}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <QuizActions quiz={quiz} size="sm" />
        <Menu
          label={t("card.menuLabel", { title: quiz.title })}
          items={[
            doc && { label: t("row.openDocument"), icon: FileText, to: `/documents/${doc._id}?tab=quizzes` },
            doc && "divider",
            { label: t("card.delete"), icon: Trash2, tone: "danger", onClick: () => onDelete(quiz) },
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
    todo: quizzes.filter((q) => !isCompleted(q)).length,
    completed: quizzes.filter(isCompleted).length,
  };
  const visible = quizzes.filter((q) => (filter === "all" ? true : filter === "completed" ? isCompleted(q) : !isCompleted(q)));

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
                "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors pointer-coarse:min-h-11",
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
