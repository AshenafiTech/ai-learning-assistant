import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/cn";
import { Button, Card, EmptyState, ErrorState, PageHeader, Progress, Skeleton } from "../../components/ui";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const QuizTakePage = () => {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const {
    data: quiz,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.quiz(quizId),
    queryFn: () =>
      quizService.getQuizById(quizId).then((res) => {
        const data = res?.data || null;
        return data ? { ...data, questions: Array.isArray(data.questions) ? data.questions : [] } : null;
      }),
    staleTime: 0,
  });

  const completed = Boolean(quiz?.completedAt);

  // A finished quiz can't be retaken yet; show its results instead
  useEffect(() => {
    if (!completed) return undefined;
    toast("This quiz has already been completed. Showing your results.", { id: "quiz-completed" });
    const timer = setTimeout(() => navigate(`/quizzes/${quizId}/results`, { replace: true }), 1200);
    return () => clearTimeout(timer);
  }, [completed, navigate, quizId]);

  if (isLoading || completed) {
    return (
      <div className="mx-auto max-w-3xl" aria-label="Loading quiz">
        <Skeleton className="mb-6 h-8 w-2/3" />
        <Skeleton className="mb-6 h-2 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title={error?.status === 404 ? "Quiz not found" : "Couldn't load this quiz"}
        message={error?.status === 404 ? "It may have been deleted." : error?.message}
        onRetry={error?.status === 404 ? undefined : refetch}
      />
    );
  }

  if (!quiz || quiz.questions.length === 0) {
    return <EmptyState title="No questions available for this quiz." />;
  }

  const questions = quiz.questions;
  const keyOf = (q, index) => q._id || q.id || index;
  const currentQuestion = questions[currentQuestionIndex];
  const currentKey = keyOf(currentQuestion, currentQuestionIndex);
  const answeredCount = Object.keys(selectedAnswers).length;
  const isLast = currentQuestionIndex === questions.length - 1;

  const handleSubmitQuiz = async () => {
    setSubmitting(true);
    try {
      const answers = questions
        .map((q, index) => {
          const selected = selectedAnswers[keyOf(q, index)];
          return typeof selected === "number" && q.options?.[selected] != null
            ? { questionIndex: index, selectedAnswer: q.options[selected] }
            : null;
        })
        .filter(Boolean);
      await quizService.submitQuiz(quizId, answers);
      toast.success("Quiz submitted.");
      for (const key of [queryKeys.quizzes, queryKeys.dashboard, queryKeys.documents]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      navigate(`/quizzes/${quizId}/results`, { state: { justSubmitted: true } });
    } catch (err) {
      const message = err?.message || "Failed to submit quiz.";
      if (/already (been )?completed/i.test(message)) {
        toast.error("This quiz has already been completed. Showing your results.");
        navigate(`/quizzes/${quizId}/results`, { replace: true });
      } else {
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={quiz.title || "Take Quiz"} />

      <div className="mb-6 space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-fg">
            Question {currentQuestionIndex + 1} of {questions.length}
          </span>
          <span className="text-muted">{answeredCount} answered</span>
        </div>
        <Progress value={currentQuestionIndex + 1} max={questions.length} label="Quiz progress" />
      </div>

      <Card className="mb-6 p-5 sm:p-6">
        <fieldset>
          <legend className="mb-5 w-full">
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-primary-text">
              Question {currentQuestionIndex + 1}
            </span>
            <span className="block text-lg font-semibold leading-relaxed text-fg">{currentQuestion.question}</span>
          </legend>

          <div className="space-y-3">
            {(currentQuestion.options || []).map((option, idx) => {
              const isSelected = selectedAnswers[currentKey] === idx;
              return (
                <label
                  key={idx}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors",
                    "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
                    isSelected
                      ? "border-primary bg-primary-soft"
                      : "border-border bg-surface hover:border-border-strong hover:bg-surface-2"
                  )}
                >
                  <input
                    type="radio"
                    name={`question-${currentKey}`}
                    value={idx}
                    checked={isSelected}
                    onChange={() => setSelectedAnswers((prev) => ({ ...prev, [currentKey]: idx }))}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                      isSelected ? "border-primary bg-primary text-primary-fg" : "border-border-strong text-muted"
                    )}
                  >
                    {LETTERS[idx] || idx + 1}
                  </span>
                  <span className="text-sm font-medium text-fg">{option}</span>
                  {isSelected && <CheckCircle2 className="ml-auto size-5 shrink-0 text-primary-text" aria-hidden="true" />}
                </label>
              );
            })}
          </div>
        </fieldset>
      </Card>

      <div className="flex items-center justify-between gap-4">
        <Button
          variant="secondary"
          leftIcon={ChevronLeft}
          onClick={() => setCurrentQuestionIndex((i) => Math.max(i - 1, 0))}
          disabled={currentQuestionIndex === 0 || submitting}
        >
          Previous
        </Button>
        {isLast ? (
          <Button onClick={handleSubmitQuiz} loading={submitting} leftIcon={CheckCircle2}>
            {submitting ? "Submitting…" : "Submit Quiz"}
          </Button>
        ) : (
          <Button
            rightIcon={ChevronRight}
            onClick={() => setCurrentQuestionIndex((i) => Math.min(i + 1, questions.length - 1))}
            disabled={submitting}
          >
            Next
          </Button>
        )}
      </div>

      <nav aria-label="Questions" className="mt-6 flex flex-wrap items-center justify-center gap-2">
        {questions.map((q, idx) => {
          const isCurrent = idx === currentQuestionIndex;
          const answered = Object.hasOwn(selectedAnswers, keyOf(q, idx));
          return (
            <button
              key={keyOf(q, idx)}
              type="button"
              onClick={() => setCurrentQuestionIndex(idx)}
              disabled={submitting}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`Question ${idx + 1}${answered ? ", answered" : ""}`}
              className={cn(
                "size-8 rounded-lg border text-xs font-semibold tabular-nums transition-colors",
                isCurrent
                  ? "border-transparent bg-primary text-primary-fg"
                  : answered
                  ? "border-transparent bg-primary-soft text-primary-text"
                  : "border-border bg-surface text-muted hover:border-border-strong"
              )}
            >
              {idx + 1}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default QuizTakePage;
