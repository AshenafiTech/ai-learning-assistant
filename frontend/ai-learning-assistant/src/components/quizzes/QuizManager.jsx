import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { BrainCircuit, Plus, Sparkles } from "lucide-react";
import quizService from "../../services/quizService";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Skeleton } from "../ui";
import QuizCard from "./QuizCard";

const QuizManager = ({ documentId }) => {
  const queryClient = useQueryClient();
  const listKey = queryKeys.quizzesForDocument(documentId);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [numQuestions, setNumQuestions] = useState("5");
  const [generating, setGenerating] = useState(false);
  const [quizToDelete, setQuizToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const {
    data: quizzes = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: listKey,
    queryFn: () =>
      quizService.getQuizzesForDocument(documentId).then((res) => {
        const list = res?.data ?? res;
        return Array.isArray(list) ? list : [];
      }),
    enabled: Boolean(documentId),
  });

  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.quizzes });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    queryClient.invalidateQueries({ queryKey: queryKeys.documents });
  };

  const handleGenerateQuiz = async (e) => {
    e.preventDefault();
    const count = Math.min(Math.max(parseInt(numQuestions, 10) || 5, 1), 20);
    setGenerating(true);
    try {
      await aiService.generateQuiz(documentId, { numQuestions: count });
      toast.success("Quiz generated.");
      setGenerateOpen(false);
      await refetch();
      invalidateRelated();
    } catch (error) {
      toast.error(error?.message || "Failed to generate quiz.");
    } finally {
      setGenerating(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await quizService.deleteQuiz(quizToDelete);
      toast.success("Quiz deleted.");
      queryClient.setQueryData(listKey, (old = []) => old.filter((q) => (q._id || q.id) !== quizToDelete));
      invalidateRelated();
      setQuizToDelete(null);
    } catch (error) {
      toast.error(error?.message || "Failed to delete quiz.");
    } finally {
      setDeleting(false);
    }
  };

  const generateButton = (label, icon) => (
    <Button leftIcon={icon} onClick={() => setGenerateOpen(true)}>
      {label}
    </Button>
  );

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading quizzes">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      );
    }
    if (isError) {
      return <ErrorState title="Couldn't load quizzes" onRetry={refetch} />;
    }
    if (quizzes.length === 0) {
      return (
        <EmptyState
          icon={BrainCircuit}
          title="No quizzes yet"
          description="Generate a multiple-choice quiz from this document to test what you've learned."
          action={generateButton("Generate Quiz", Sparkles)}
        />
      );
    }
    return (
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quizzes.map((quiz) => (
          <li key={quiz._id || quiz.id}>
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
            <h3 className="text-lg font-semibold text-fg">Your quizzes</h3>
            <p className="mt-0.5 text-sm text-muted">
              {quizzes.length} {quizzes.length === 1 ? "quiz" : "quizzes"} for this document
            </p>
          </div>
          {generateButton("Generate Quiz", Plus)}
        </div>
      )}

      {renderContent()}

      <Dialog
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate Quiz"
        description="Gobez writes multiple-choice questions from this document."
        dismissible={!generating}
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenerateOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button type="submit" form="generate-quiz-form" loading={generating} leftIcon={Sparkles}>
              {generating ? "Generating…" : "Generate"}
            </Button>
          </>
        }
      >
        <form id="generate-quiz-form" onSubmit={handleGenerateQuiz}>
          <Field
            label="Number of questions"
            type="number"
            min={1}
            max={20}
            inputMode="numeric"
            value={numQuestions}
            onChange={(e) => setNumQuestions(e.target.value)}
            hint="Between 1 and 20. 5–10 works best."
            disabled={generating}
            required
          />
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(quizToDelete)}
        onClose={() => setQuizToDelete(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete quiz?"
        description="This quiz and its results will be permanently removed."
        confirmLabel="Delete quiz"
      />
    </div>
  );
};

export default QuizManager;
