import React, { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { BookOpen, ClipboardList, Headphones, Lightbulb, Network, Sparkles, X } from "lucide-react";
import aiService from "../../services/aiService";
import { queryKeys } from "../../lib/queryClient";
import { timeAgo } from "../../lib/format";
import { Button, Card, CardHeader, Field, Skeleton } from "../ui";

const Markdown = lazy(() => import("../ui/Markdown"));
const StudyGuide = lazy(() => import("./StudyGuide"));
const MindMap = lazy(() => import("./MindMap"));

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

// Study tools saved on the server per document and language, like the summary
const STUDY_TOOLS = {
  guide: {
    icon: ClipboardList,
    queryKey: queryKeys.studyGuide,
    load: aiService.getStudyGuide,
    generate: aiService.generateStudyGuide,
    View: ({ content }) => <StudyGuide guide={content} />,
  },
  mindmap: {
    icon: Network,
    queryKey: queryKeys.mindMap,
    load: aiService.getMindMap,
    generate: aiService.generateMindMap,
    View: ({ content }) => <MindMap map={content} />,
  },
};

/** A study tool card: generate (or regenerate), then show the saved result. */
const StudyToolCard = ({ tool, documentId, busy, onBusy }) => {
  const { t } = useTranslation("tools");
  const queryClient = useQueryClient();
  const { icon, queryKey, load, generate, View } = STUDY_TOOLS[tool];
  const { data: saved, isLoading } = useQuery({ queryKey: queryKey(documentId), queryFn: () => load(documentId) });
  const mutation = useMutation({
    mutationFn: () => generate(documentId),
    onMutate: () => onBusy(true),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey(documentId), data);
      toast.success(t(`${tool}.done`));
    },
    onError: (error) => toast.error(error?.message || t(`${tool}.failed`)),
    onSettled: () => {
      onBusy(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    },
  });
  const content = saved?.content;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <IconTile icon={icon} />
          <CardHeader as="h3" title={t(`${tool}.title`)} description={t(`${tool}.description`)} />
        </div>
        <Button
          onClick={() => mutation.mutate()}
          loading={mutation.isPending}
          disabled={busy || isLoading}
          leftIcon={Sparkles}
          variant={content ? "secondary" : "primary"}
          className="w-full sm:w-auto"
        >
          {mutation.isPending ? t(`${tool}.generating`) : content ? t(`${tool}.again`) : t(`${tool}.action`)}
        </Button>
      </div>
      {(isLoading || (mutation.isPending && !content)) && <ResultSkeleton />}
      {content && (
        <div className="mt-5 rounded-lg border border-border bg-bg/60 p-4 animate-in fade-in-0 duration-200">
          {saved.updatedAt && <p className="mb-3 text-xs text-subtle">{t("summary.saved", { time: timeAgo(saved.updatedAt) })}</p>}
          <Suspense fallback={<ResultSkeleton />}>
            <View content={content} />
          </Suspense>
        </div>
      )}
    </Card>
  );
};

/** Audio overview: shown only while the server has the feature on (AUDIO_OVERVIEWS). */
const AudioOverviewCard = ({ documentId, busy, onBusy }) => {
  const { t } = useTranslation("tools");
  const queryClient = useQueryClient();
  const key = queryKeys.audioOverview(documentId);
  const { data, isLoading } = useQuery({ queryKey: key, queryFn: () => aiService.getAudioOverview(documentId) });
  const mutation = useMutation({
    mutationFn: () => aiService.generateAudioOverview(documentId),
    onMutate: () => onBusy(true),
    onSuccess: (audio) => {
      queryClient.setQueryData(key, { enabled: true, audio });
      toast.success(t("audio.done"));
    },
    onError: (error) => toast.error(error?.message || t("audio.failed")),
    onSettled: () => {
      onBusy(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.usage });
    },
  });
  if (!data?.enabled) return null;
  const audio = data.audio;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <IconTile icon={Headphones} />
          <CardHeader as="h3" title={t("audio.title")} description={t("audio.description")} />
        </div>
        <Button
          onClick={() => mutation.mutate()}
          loading={mutation.isPending}
          disabled={busy || isLoading}
          leftIcon={Sparkles}
          variant={audio ? "secondary" : "primary"}
          className="w-full sm:w-auto"
        >
          {mutation.isPending ? t("audio.generating") : audio ? t("audio.again") : t("audio.action")}
        </Button>
      </div>
      {mutation.isPending && <p className="mt-3 text-sm text-muted">{t("audio.wait")}</p>}
      {audio?.content?.url && (
        <div className="mt-5 rounded-lg border border-border bg-bg/60 p-4">
          {audio.updatedAt && <p className="mb-3 text-xs text-subtle">{t("summary.saved", { time: timeAgo(audio.updatedAt) })}</p>}
          <audio controls preload="metadata" src={audio.content.url} className="w-full" aria-label={t("audio.title")}>
            <a href={audio.content.url}>{t("audio.download")}</a>
          </audio>
          {audio.content.script && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-primary-text">{t("audio.script")}</summary>
              <p className="mt-2 whitespace-pre-line leading-relaxed text-muted">{audio.content.script}</p>
            </details>
          )}
        </div>
      )}
    </Card>
  );
};

const AIActions = () => {
  const { t } = useTranslation("tools");
  const { id: documentId } = useParams();
  const queryClient = useQueryClient();
  const [loadingAction, setLoadingAction] = useState(null);
  const [concept, setConcept] = useState("");
  const [explanation, setExplanation] = useState(null); // { concept, text }
  const [toolBusy, setToolBusy] = useState(false); // one AI request at a time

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
            disabled={Boolean(loadingAction) || toolBusy || loadingSaved}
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

      {Object.keys(STUDY_TOOLS).map((tool) => (
        <StudyToolCard key={tool} tool={tool} documentId={documentId} busy={Boolean(loadingAction) || toolBusy} onBusy={setToolBusy} />
      ))}
      <AudioOverviewCard documentId={documentId} busy={Boolean(loadingAction) || toolBusy} onBusy={setToolBusy} />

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
            disabled={Boolean(loadingAction) || toolBusy || !concept.trim()}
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
