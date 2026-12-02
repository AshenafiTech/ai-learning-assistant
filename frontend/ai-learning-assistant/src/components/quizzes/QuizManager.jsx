import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { BrainCircuit, SlidersHorizontal, Zap } from "lucide-react";
import quizService from "../../services/quizService";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from "../ui";
import QuizCard from "./QuizCard";
import QuizGenerateDialog from "./QuizGenerateDialog";
import { QUICK_QUIZ, quizIdOf } from "./quizUtils";

/** The document's "Practice Quizzes" tab: its quizzes, a one-tap quick quiz, and a quiz with options. */
const QuizManager = ({ documentId }) => {
  const { t } = useTranslation("quizzes");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const listKey = queryKeys.quizzesForDocument(documentId);

  const [optionsOpen, setOptionsOpen] = useState(false);
  const [quizToDelete, setQuizToDelete] = useState(null);

  const {
    data: quizzes = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: listKey,
    queryFn: () => quizService.getQuizzesForDocument(documentId),
    enabled: Boolean(documentId),
  });

  const invalidateRelated = () => {
    for (const key of [queryKeys.quizzes, queryKeys.dashboard, queryKeys.documents]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };

  // `variables.quick` tells the one-tap path (errors as toasts) from the dialog (errors shown inline)
  const generate = useMutation({
    mutationFn: ({ options }) => aiService.generateQuiz(documentId, options).then((body) => body?.data),
    onSuccess: (quiz) => {
      invalidateRelated();
      toast.success(t("generate.success"));
      setOptionsOpen(false);
      const id = quizIdOf(quiz);
      if (id) navigate(`/quizzes/${id}`);
    },
    onError: (error, { quick }) => {
      if (quick) toast.error(error?.message || t("generate.error"));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.usage }),
  });
  const quickPending = generate.isPending && generate.variables?.quick;
  const dialogError = generate.isError && !generate.variables?.quick ? generate.error?.message || t("generate.error") : null;

  const remove = useMutation({
    mutationFn: (quiz) => quizService.deleteQuiz(quizIdOf(quiz)),
    onSuccess: (_, quiz) => {
      toast.success(t("delete.success"));
      queryClient.setQueryData(listKey, (old = []) => old.filter((q) => quizIdOf(q) !== quizIdOf(quiz)));
      invalidateRelated();
      setQuizToDelete(null);
    },
    onError: (error) => toast.error(error?.message || t("common:errors.generic")),
  });

  const openOptions = () => {
    if (!generate.isPending) generate.reset();
    setOptionsOpen(true);
  };

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button
        leftIcon={Zap}
        loading={quickPending}
        disabled={generate.isPending && !quickPending}
        onClick={() => generate.mutate({ options: QUICK_QUIZ, quick: true })}
      >
        {quickPending ? t("generate.generating") : t("generate.quick")}
      </Button>
      <Button variant="secondary" leftIcon={SlidersHorizontal} onClick={openOptions} disabled={quickPending}>
        {t("generate.custom")}
      </Button>
    </div>
  );

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={t("loading")}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-52" />
          ))}
        </div>
      );
    }
    if (isError) {
      return <ErrorState title={t("error")} onRetry={refetch} />;
    }
    if (quizzes.length === 0) {
      return (
        <EmptyState
          icon={BrainCircuit}
          title={t("manager.emptyTitle")}
          description={t("manager.emptyDescription")}
          action={actions}
        />
      );
    }
    return (
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quizzes.map((quiz) => (
          <li key={quizIdOf(quiz)}>
            <QuizCard quiz={quiz} onDelete={setQuizToDelete} />
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="space-y-5">
      {quizzes.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-fg">{t("manager.title")}</h3>
            <p className="mt-0.5 text-sm text-muted">{t("manager.count", { count: quizzes.length })}</p>
          </div>
          {actions}
        </div>
      )}

      {renderContent()}

      <QuizGenerateDialog
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        onGenerate={(options) => generate.mutate({ options, quick: false })}
        onEdit={() => generate.isError && generate.reset()}
        generating={generate.isPending && !quickPending}
        error={dialogError}
      />

      <ConfirmDialog
        open={Boolean(quizToDelete)}
        onClose={() => !remove.isPending && setQuizToDelete(null)}
        onConfirm={() => quizToDelete && remove.mutate(quizToDelete)}
        loading={remove.isPending}
        title={t("delete.title")}
        description={t("delete.description", { title: quizToDelete?.title || "" })}
        confirmLabel={t("delete.confirm")}
      />
    </div>
  );
};

export default QuizManager;
