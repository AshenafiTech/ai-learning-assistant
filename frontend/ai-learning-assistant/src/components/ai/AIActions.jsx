import React, { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { BookOpen, Lightbulb, Sparkles, X } from "lucide-react";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { Button, Card, CardHeader, Field, Skeleton } from "../ui";

const Markdown = lazy(() => import("../ui/Markdown"));

const ResultPanel = ({ title, content, onDismiss }) => (
  <div className="mt-5 rounded-lg border border-border bg-bg/60 p-4 animate-in fade-in-0 duration-200">
    <div className="mb-2 flex items-center justify-between gap-2">
      <h4 className="text-sm font-semibold text-fg">{title}</h4>
      <Button variant="ghost" size="icon-sm" aria-label={`Dismiss ${title.toLowerCase()}`} onClick={onDismiss}>
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
    <Suspense fallback={<p className="whitespace-pre-wrap text-sm text-fg">{content}</p>}>
      <Markdown>{content}</Markdown>
    </Suspense>
  </div>
);

const ResultSkeleton = () => (
  <div className="mt-5 space-y-2" aria-hidden="true">
    <Skeleton className="h-4 w-1/3" />
    <Skeleton className="h-4 w-full" />
    <Skeleton className="h-4 w-11/12" />
    <Skeleton className="h-4 w-4/5" />
  </div>
);

const IconTile = ({ icon: Icon }) => (
  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
    <Icon className="size-5" aria-hidden="true" />
  </div>
);

const AIActions = () => {
  const { id: documentId } = useParams();
  const queryClient = useQueryClient();
  const [loadingAction, setLoadingAction] = useState(null);
  const [summary, setSummary] = useState("");
  const [concept, setConcept] = useState("");
  const [explanation, setExplanation] = useState(null); // { concept, text }

  const handleGenerateSummary = async () => {
    setLoadingAction("summary");
    try {
      const res = await aiService.generateSummary(documentId);
      setSummary(res?.data?.summary || res?.summary || "No summary returned.");
      toast.success("Summary generated.");
    } catch (error) {
      toast.error(error?.message || "Failed to generate summary.");
    } finally {
      setLoadingAction(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  const handleExplainConcept = async (e) => {
    e.preventDefault();
    const topic = concept.trim();
    if (!topic) return;
    setLoadingAction("explain");
    try {
      const res = await aiService.explainConcept(documentId, topic);
      setExplanation({ concept: topic, text: res?.data?.explanation || res?.explanation || "No explanation returned." });
      setConcept("");
    } catch (error) {
      toast.error(error?.message || "Failed to explain concept.");
    } finally {
      setLoadingAction(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <IconTile icon={BookOpen} />
            <CardHeader
              as="h3"
              title="Generate Summary"
              description="A concise summary of the whole document with its key ideas."
            />
          </div>
          <Button
            onClick={handleGenerateSummary}
            loading={loadingAction === "summary"}
            disabled={Boolean(loadingAction)}
            leftIcon={Sparkles}
            className="w-full sm:w-auto"
          >
            {loadingAction === "summary" ? "Generating…" : summary ? "Summarize again" : "Summarize"}
          </Button>
        </div>
        {loadingAction === "summary" && !summary && <ResultSkeleton />}
        {summary && <ResultPanel title="Summary" content={summary} onDismiss={() => setSummary("")} />}
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <IconTile icon={Lightbulb} />
          <CardHeader
            as="h3"
            title="Explain a Concept"
            description="Name a topic from the document to get a clear explanation with an example."
          />
        </div>
        <form onSubmit={handleExplainConcept} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            label="Concept to explain"
            labelHidden
            className="flex-1"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder="e.g., 'React Hooks', 'Machine Learning', etc."
            disabled={loadingAction === "explain"}
          />
          <Button
            type="submit"
            loading={loadingAction === "explain"}
            disabled={Boolean(loadingAction) || !concept.trim()}
            leftIcon={Lightbulb}
            className="w-full sm:w-auto"
          >
            {loadingAction === "explain" ? "Explaining…" : "Explain"}
          </Button>
        </form>
        {loadingAction === "explain" && <ResultSkeleton />}
        {explanation && loadingAction !== "explain" && (
          <ResultPanel
            title={`Explanation: ${explanation.concept}`}
            content={explanation.text}
            onDismiss={() => setExplanation(null)}
          />
        )}
      </Card>
    </div>
  );
};

export default AIActions;
