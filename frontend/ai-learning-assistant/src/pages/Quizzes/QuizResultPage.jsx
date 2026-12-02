import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { ArrowLeft, BookOpen, CheckCircle2, RotateCcw, Sparkles, Target, Trophy, XCircle } from "lucide-react";
import quizService from "../../services/quizService";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { formatDateTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import { celebrate } from "../../lib/celebrate";
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, PageHeader, Skeleton } from "../../components/ui";

const scoreTone = (score) => (score >= 80 ? "success" : score >= 50 ? "warning" : "danger");
const SCORE_TEXT = { success: "text-success", warning: "text-warning", danger: "text-danger" };

// Scores that earn the "Gobez!" celebration
const GOBEZ_SCORE = 70;

const scoreMessage = (score) => {
  if (score >= GOBEZ_SCORE) return "Gobez! Excellent work.";
  if (score >= 60) return "Good job!";
  if (score >= 40) return "There is room for improvement.";
  return "Keep practicing to improve your score.";
};

const OPTION_STYLES = {
  correct: "border-success/40 bg-success-soft",
  wrong: "border-danger/40 bg-danger-soft",
  neutral: "border-border bg-surface",
};

const QuizResultPage = () => {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [numQuestions, setNumQuestions] = useState("5");

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.quizResults(quizId),
    queryFn: () => quizService.getQuizResults(quizId).then((res) => res?.data || null),
  });

  // Celebrate a great score right after submitting (once; not on later visits or reloads)
  const location = useLocation();
  const justSubmitted = Boolean(location.state?.justSubmitted);
  const resultScore = data?.quiz?.score;
  useEffect(() => {
    if (!justSubmitted || resultScore == null) return;
    if (resultScore >= GOBEZ_SCORE) celebrate();
    navigate(location.pathname, { replace: true, state: null });
  }, [justSubmitted, resultScore, navigate, location.pathname]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl" aria-label="Loading results">
        <Skeleton className="mb-3 h-4 w-48" />
        <Skeleton className="mb-6 h-8 w-2/3" />
        <Skeleton className="mb-6 h-56 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (isError) {
    return <ErrorState title="Couldn't load these results" message={error?.message} onRetry={refetch} />;
  }

  if (!data?.quiz) {
    return <EmptyState title="No results available for this quiz." />;
  }

  const { quiz, results: detailedResults = [] } = data;
  const documentId = quiz.document?._id;
  const score = quiz.score ?? 0;
  const totalQuestions = detailedResults.length;
  const correctAnswers = detailedResults.filter((r) => r.isCorrect).length;
  const incorrectAnswers = totalQuestions - correctAnswers;
  const tone = scoreTone(score);

  const handleGenerateNewQuiz = async (e) => {
    e.preventDefault();
    if (!documentId) {
      toast.error("The source document for this quiz was deleted.");
      return;
    }
    setGenerating(true);
    try {
      const count = Math.min(Math.max(parseInt(numQuestions, 10) || 5, 1), 20);
      await aiService.generateQuiz(documentId, { numQuestions: count });
      toast.success("New quiz generated.");
      setGenerateOpen(false);
      for (const key of [queryKeys.quizzes, queryKeys.dashboard, queryKeys.documents]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      navigate(`/documents/${documentId}?tab=quizzes`);
    } catch (err) {
      toast.error(err?.message || "Failed to generate a new quiz.");
    } finally {
      setGenerating(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  const back = (
    <Link
      to={documentId ? `/documents/${documentId}?tab=quizzes` : "/quizzes"}
      className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {documentId ? "Return to Source Document" : "All quizzes"}
    </Link>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={back}
        title={quiz.title || "Quiz results"}
        description={[quiz.document?.title, quiz.completedAt && `Completed ${formatDateTime(quiz.completedAt)}`]
          .filter(Boolean)
          .join(" · ")}
      />

      <Card className="mb-8 p-6 text-center sm:p-8">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
          <Trophy className="size-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-subtle">Quiz performance</p>
        <p className={cn("mt-1 text-5xl font-bold tabular-nums", SCORE_TEXT[tone])}>{score}%</p>
        <p className="mt-2 text-lg font-semibold text-fg">{scoreMessage(score)}</p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Badge icon={Target}>{totalQuestions} Total Questions</Badge>
          <Badge tone="success" icon={CheckCircle2}>
            {correctAnswers} Correct Answers
          </Badge>
          <Badge tone="danger" icon={XCircle}>
            {incorrectAnswers} Incorrect Answers
          </Badge>
        </div>

        {documentId && (
          <div className="mt-6 border-t border-border pt-6">
            <Button variant="secondary" leftIcon={RotateCcw} onClick={() => setGenerateOpen(true)}>
              Try a new quiz
            </Button>
          </div>
        )}
      </Card>

      <h2 className="mb-4 text-lg font-semibold text-fg">Review your answers</h2>
      <ol className="mb-12 space-y-4">
        {detailedResults.map((result, index) => {
          const selectedAnswer = result.selectedAnswer || "";
          const correctAnswer = result.correctAnswer || "";
          return (
            <li key={result.questionIndex ?? index}>
              <Card className="p-5 sm:p-6">
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <h3 className="font-semibold leading-snug text-fg">
                    Question {index + 1}: {result.question || ""}
                  </h3>
                  <Badge tone={result.isCorrect ? "success" : "danger"} className="self-start">
                    {result.isCorrect ? "Correct" : selectedAnswer ? "Incorrect" : "Not answered"}
                  </Badge>
                </div>

                {Array.isArray(result.options) && result.options.length > 0 && (
                  <ul className="space-y-2">
                    {result.options.map((option, optIdx) => {
                      const isCorrect = option === correctAnswer;
                      const isSelected = option === selectedAnswer;
                      const state = isCorrect ? "correct" : isSelected ? "wrong" : "neutral";
                      return (
                        <li
                          key={`${index}-${optIdx}`}
                          className={cn("flex items-center gap-3 rounded-lg border px-3 py-2.5", OPTION_STYLES[state])}
                        >
                          <span
                            aria-hidden="true"
                            className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border-strong text-xs font-semibold text-muted"
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="flex-1 text-sm text-fg">{option}</span>
                          {isSelected && <span className="sr-only text-xs font-medium text-muted sm:not-sr-only">Your answer</span>}
                          {isCorrect && <CheckCircle2 className="size-5 shrink-0 text-success" role="img" aria-label="Correct answer" />}
                          {!isCorrect && isSelected && <XCircle className="size-5 shrink-0 text-danger" role="img" aria-label="Incorrect" />}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {result.explanation && (
                  <div className="mt-4 flex gap-3 rounded-lg bg-surface-2 p-4">
                    <BookOpen className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden="true" />
                    <div>
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-subtle">Explanation</p>
                      <p className="text-sm leading-relaxed text-fg">{result.explanation}</p>
                    </div>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      <Dialog
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Create New Quiz"
        description="You've completed this quiz. Generate a fresh set of questions from the same document."
        dismissible={!generating}
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenerateOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button type="submit" form="new-quiz-form" loading={generating} leftIcon={Sparkles}>
              {generating ? "Creating quiz…" : "Create New Quiz"}
            </Button>
          </>
        }
      >
        <form id="new-quiz-form" onSubmit={handleGenerateNewQuiz}>
          <Field
            label="Number of questions"
            type="number"
            min={1}
            max={20}
            inputMode="numeric"
            value={numQuestions}
            onChange={(e) => setNumQuestions(e.target.value)}
            hint="Between 1 and 20. 5–10 is ideal for focused practice."
            disabled={generating}
            required
          />
        </form>
      </Dialog>
    </div>
  );
};

export default QuizResultPage;
