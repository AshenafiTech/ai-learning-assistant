import React, { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { BookOpen, Lightbulb, Sparkles, X } from "lucide-react";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { Button, Card, CardHeader, Field, Skeleton } from "../ui";

const Markdown = lazy(() => import("../ui/Markdown"));

const ResultPanel = ({ title, meta, content, onDismiss }) => {
  const { t } = useTranslation("tools");
  return (
  <div className="mt-5 rounded-lg border border-border bg-bg/60 p-4 animate-in fade-in-0 duration-200">
    <div className="mb-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-fg">{title}</h4>
        {meta && <p className="text-xs text-subtle">{meta}</p>}
      </div>
      {onDismiss && (
        <Button variant="ghost" size="icon-sm" aria-label={t("dismiss", { title })} onClick={onDismiss}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      )}
    </div>
    <Suspense fallback={<p className="whitespace-pre-wrap text-sm text-fg">{content}</p>}>
      <Markdown>{content}</Markdown>
    </Suspense>
  </div>
  );
};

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
  const { t } = useTranslation("tools");
  const { id: documentId } = useParams();
  const queryClient = useQueryClient();
  const [loadingAction, setLoadingAction] = useState(null);
  const [concept, setConcept] = useState("");
  const [explanation, setExplanation] = useState(null); // { concept, text }

  // The last summary is saved on the server, so reopening it costs no AI quota
  const { data: saved, isLoading: loadingSaved } = useQuery({
    queryKey: queryKeys.summary(documentId),
    queryFn: () => aiService.getSavedSummary(documentId),
  });

  const handleGenerateSummary = async () => {
    setLoadingAction("summary");
    try {
      const res = await aiService.generateSummary(documentId);
      const data = res?.data || res;
      queryClient.setQueryData(queryKeys.summary(documentId), {
        summary: data?.summary || "",
        language: data?.language,
        updatedAt: data?.updatedAt || new Date().toISOString(),
      });
      toast.success(t("summary.done"));
    } catch (error) {
      toast.error(error?.message || t("summary.failed"));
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
      setExplanation({ concept: topic, text: res?.data?.explanation || res?.explanation || "" });
      setConcept("");
    } catch (error) {
      toast.error(error?.message || t("explain.failed"));
    } finally {
      setLoadingAction(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    }
  };

  const summary = saved?.summary;

  return (
    <div className="space-y-4">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <IconTile icon={BookOpen} />
            <CardHeader as="h3" title={t("summary.title")} description={t("summary.description")} />
          </div>
          <Button
            onClick={handleGenerateSummary}
            loading={loadingAction === "summary"}
            disabled={Boolean(loadingAction) || loadingSaved}
            leftIcon={Sparkles}
            variant={summary ? "secondary" : "primary"}
            className="w-full sm:w-auto"
          >
            {loadingAction === "summary" ? t("summary.generating") : summary ? t("summary.again") : t("summary.action")}
          </Button>
        </div>
        {(loadingSaved || (loadingAction === "summary" && !summary)) && <ResultSkeleton />}
        {summary && (
          <ResultPanel
            title={t("summary.resultTitle")}
            meta={saved?.updatedAt ? t("summary.saved", { time: timeAgo(saved.updatedAt) }) : undefined}
            content={summary}
          />
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <IconTile icon={Lightbulb} />
          <CardHeader as="h3" title={t("explain.title")} description={t("explain.description")} />
        </div>
        <form onSubmit={handleExplainConcept} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            label={t("explain.label")}
            labelHidden
            className="flex-1"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder={t("explain.placeholder")}
            disabled={loadingAction === "explain"}
          />
          <Button
            type="submit"
            loading={loadingAction === "explain"}
            disabled={Boolean(loadingAction) || !concept.trim()}
            leftIcon={Lightbulb}
            className="w-full sm:w-auto"
          >
            {loadingAction === "explain" ? t("explain.generating") : t("explain.action")}
          </Button>
        </form>
        {loadingAction === "explain" && <ResultSkeleton />}
        {explanation && loadingAction !== "explain" && (
          <ResultPanel
            title={t("explain.resultTitle", { concept: explanation.concept })}
            content={explanation.text}
            onDismiss={() => setExplanation(null)}
          />
        )}
      </Card>
    </div>
  );
};

export default AIActions;
