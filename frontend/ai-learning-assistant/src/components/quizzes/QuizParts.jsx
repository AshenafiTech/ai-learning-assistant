import React, { lazy, Suspense, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BookOpen, CheckCircle2, CircleDashed, FileText, Lightbulb, MessageSquareText, MinusCircle, Sparkles, XCircle } from "lucide-react";
import quizService from "../../services/quizService";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/cn";
import { Badge, Button } from "../ui";
import { CitationChip, SourceCard, SourceList } from "../chat/Citations";
import { CitationContext, linkCitations, withoutCitations } from "../chat/citationUtils";
import { answerFor, documentPageLink, GRADE_TONE } from "./quizUtils";

const Markdown = lazy(() => import("../ui/Markdown"));

const GRADE_ICON = { correct: CheckCircle2, partial: MinusCircle, incorrect: XCircle };

/** "Correct" / "Partly correct" / "Incorrect" / "Not answered". */
export const GradeBadge = ({ answer, className }) => {
  const { t } = useTranslation("quizzes");
  const unanswered = !answer?.response;
  if (!answer?.grade) return null;
  if (unanswered) {
    return (
      <Badge icon={CircleDashed} className={className}>
        {t("grade.unanswered")}
      </Badge>
    );
  }
  return (
    <Badge tone={GRADE_TONE[answer.grade]} icon={GRADE_ICON[answer.grade]} className={className}>
      {t(`grade.${answer.grade}`)}
    </Badge>
  );
};

/** "Page 4" chip that opens the source PDF at that page. */
export const PageChip = ({ documentId, page, className }) => {
  const { t } = useTranslation("quizzes");
  if (!documentId || !page) return null;
  return (
    <Link
      to={documentPageLink(documentId, page)}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-xs font-medium text-primary-text",
        "transition-colors hover:bg-primary/20 pointer-coarse:min-h-10",
        className
      )}
      aria-label={t("page.open", { page })}
    >
      <FileText className="size-3.5" aria-hidden="true" />
      {t("page.label", { page })}
    </Link>
  );
};

const Block = ({ icon: Icon, label, children, tone = "neutral" }) => (
  <div className={cn("flex gap-3 rounded-lg p-3.5", tone === "primary" ? "bg-primary-soft/60" : "bg-surface-2")}>
    <Icon className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden="true" />
    <div className="min-w-0 flex-1">
      <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-subtle">{label}</p>
      <div className="text-sm leading-relaxed whitespace-pre-line text-fg">{children}</div>
    </div>
  </div>
);

/**
 * What a graded answer reveals: the correct (or model) answer, Gobez's feedback on short answers,
 * the explanation and the page it comes from.
 * `pageDocumentId` is set only for PDFs (other documents have no pages to open).
 */
export const AnswerDetails = ({ question, answer, pageDocumentId, showCorrectAnswer = true }) => {
  const { t } = useTranslation("quizzes");
  const short = question.type === "short";
  const feedback = short && answer?.feedback;
  return (
    <div className="space-y-2.5">
      {showCorrectAnswer && question.correctAnswer && (
        <Block icon={CheckCircle2} label={t(short ? "review.modelAnswer" : "review.correctAnswer")}>
          {question.correctAnswer}
        </Block>
      )}
      {feedback && (
        <Block icon={Sparkles} label={t("review.feedback")} tone="primary">
          {answer.feedback}
        </Block>
      )}
      {short && answer?.gradedBy === "auto" && answer.response && (
        <p className="text-xs text-subtle">{t("review.autoGraded")}</p>
      )}
      {question.explanation && (
        <Block icon={Lightbulb} label={t("review.explanation")}>
          {question.explanation}
        </Block>
      )}
      {pageDocumentId && question.page ? (
        <PageChip documentId={pageDocumentId} page={question.page} />
      ) : null}
    </div>
  );
};

// Citation markers become links to #cite-S2; render those as chips
const MARKDOWN_COMPONENTS = {
  a: ({ node, href, children, ...props }) =>
    href?.startsWith("#cite-") ? (
      <CitationChip id={href.slice(6)} />
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    ),
};

/** An AI explanation in Markdown, with [S1] citations as chips that open the quoted passage. */
const CitedExplanation = ({ explanation, pageDocumentId }) => {
  const navigate = useNavigate();
  const [active, setActive] = useState(null);
  const text = explanation.text || "";
  const byId = useMemo(() => new Map((explanation.sources || []).map((s) => [s.id, s])), [explanation.sources]);
  const cited = useMemo(() => {
    const ids = [...text.matchAll(/S\d+/g)].map((m) => m[0]).filter((id) => byId.has(id));
    return [...new Set(ids)];
  }, [text, byId]);
  const context = useMemo(() => ({ sources: byId, active, onSelect: setActive }), [byId, active]);
  const activeSource = active && byId.get(active);

  return (
    <>
      <CitationContext.Provider value={context}>
        <Suspense fallback={<p className="whitespace-pre-wrap text-sm leading-relaxed">{withoutCitations(text)}</p>}>
          <Markdown components={MARKDOWN_COMPONENTS}>{linkCitations(text)}</Markdown>
        </Suspense>
        <SourceList ids={cited} />
      </CitationContext.Provider>
      {activeSource && (
        <SourceCard
          id={active}
          source={activeSource}
          onClose={() => setActive(null)}
          canShowPage={Boolean(pageDocumentId)}
          onShowPage={(page) => navigate(documentPageLink(pageDocumentId, page))}
        />
      )}
    </>
  );
};

/** "Explain my mistake": Gobez explains a wrong answer from the document (saved after the first time). */
export const ExplainMistake = ({ attemptId, questionIndex, explanation, pageDocumentId }) => {
  const { t } = useTranslation("quizzes");
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => quizService.explainAnswer(attemptId, questionIndex),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.quizAttempt(attemptId), (old) =>
        old && answerFor(old, questionIndex)
          ? {
              ...old,
              answers: old.answers.map((a) => (a.questionIndex === questionIndex ? { ...a, aiExplanation: result } : a)),
            }
          : old
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.usage }),
  });

  if (explanation?.text) {
    return (
      <div className="rounded-lg border border-primary/25 bg-surface p-4" aria-live="polite">
        <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-text">
          <MessageSquareText className="size-3.5" aria-hidden="true" />
          {t("explain.title")}
        </p>
        <CitedExplanation explanation={explanation} pageDocumentId={pageDocumentId} />
      </div>
    );
  }

  return (
    <div aria-live="polite">
      <Button
        variant="soft"
        size="sm"
        leftIcon={Sparkles}
        loading={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? t("explain.loading") : t("explain.action")}
      </Button>
      {mutation.isError && (
        <p role="alert" className="mt-2 text-xs font-medium text-danger">
          {mutation.error?.message || t("explain.error")}
        </p>
      )}
      {!mutation.isPending && !mutation.isError && (
        <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-subtle">
          <BookOpen className="size-3.5" aria-hidden="true" />
          {t("explain.hint")}
        </p>
      )}
    </div>
  );
};
