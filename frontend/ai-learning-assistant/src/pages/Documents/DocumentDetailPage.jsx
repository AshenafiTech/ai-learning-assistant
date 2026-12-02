import React, { lazy, Suspense, useCallback, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Trans, useTranslation } from "react-i18next";
import { AlertTriangle, ArrowLeft, BrainCircuit, FileText, Layers, Library, MessageSquare, Sparkles } from "lucide-react";
import documentService from "../../services/documentService";
import { queryKeys } from "../../lib/queryClient";
import { formatBytes, formatDate } from "../../lib/format";
import { cn } from "../../lib/cn";
import { BASE_URL } from "../../utils/apiPaths";
import useMediaQuery from "../../hooks/useMediaQuery";
import { ErrorState, PageHeader, Skeleton, Tabs } from "../../components/ui";
import LazyPdfViewer from "../../components/documents/LazyPdfViewer";
import ChatInterface from "../../components/chat/ChatInterface";
import AIActions from "../../components/ai/AIActions";
import FlashcardManager from "../../components/flashcards/FlashcardManager";
import QuizManager from "../../components/quizzes/QuizManager";

const Markdown = lazy(() => import("../../components/ui/Markdown"));

/** From this width the chat tab shows the document beside the chat. */
const SPLIT_QUERY = "(min-width: 1280px)";

const getPdfUrl = (filePath) => {
  if (!filePath) return null;
  if (/^https?:\/\//.test(filePath)) return filePath;
  return `${BASE_URL.replace(/\/$/, "")}${filePath.startsWith("/") ? "" : "/"}${filePath}`;
};

/** The original PDF, if it can still be shown (library topics have notes instead). */
const getPdf = (document) => {
  const url = getPdfUrl(document.filePath);
  return document.fileAvailable !== false && url ? url : null;
};

const hasLibraryNotes = (document) => document.sourceType === "library" && Boolean(document.library);

const BackLink = () => {
  const { t } = useTranslation("document");
  return (
    <Link
      to="/documents"
      className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t("back")}
    </Link>
  );
};

const Notice = ({ children }) => (
  <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-fg">
    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
    <p>{children}</p>
  </div>
);

/** Study notes for a topic added from the library (instead of a PDF). */
const LibraryNotes = ({ library }) => {
  const { t } = useTranslation("document");
  const source = library.source;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="p-5 sm:p-7">
        <Suspense fallback={<Skeleton className="h-64" />}>
          <Markdown className="prose-base">{library.notes}</Markdown>
        </Suspense>
      </div>
      {source?.url && (
        <p className="border-t border-border bg-surface-2/60 px-5 py-3 text-xs text-subtle">
          <Trans
            t={t}
            i18nKey="library.attribution"
            values={{ title: source.title, publisher: source.publisher, license: source.license }}
            components={{
              // Not "source"/"link": void HTML tags can't wrap text in Trans
              sourceLink: (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-fg"
                />
              ),
            }}
          />
        </p>
      )}
    </div>
  );
};

/** "Document Content" tab: the PDF (or the library notes). */
const DocumentContent = ({ document, page, onPageChange, onSelectionAction }) => {
  const { t } = useTranslation("document");
  if (hasLibraryNotes(document)) return <LibraryNotes library={document.library} />;

  const pdfUrl = getPdf(document);
  if (!pdfUrl) return <Notice>{t("notices.fileUnavailable")}</Notice>;

  return (
    // Edge to edge on phones: every pixel of width makes the page text bigger
    <div className="-mx-4 sm:mx-0">
      <LazyPdfViewer
        url={pdfUrl}
        title={document.fileName || document.title}
        page={page}
        onPageChange={onPageChange}
        onSelectionAction={onSelectionAction}
        className="h-[calc(100dvh-4rem)] min-h-[22rem] scroll-mt-14 border-y border-border sm:h-[calc(100dvh-6rem)] sm:scroll-mt-18 sm:rounded-xl sm:border sm:shadow-xs"
      />
    </div>
  );
};

/** Wide screens: the document beside the chat, both filling the window height. */
const SplitDocument = ({ document, page, onPageChange, onSelectionAction }) => {
  const { t } = useTranslation("document");
  if (hasLibraryNotes(document)) {
    return (
      <div className="custom-scrollbar h-full overflow-y-auto rounded-xl">
        <LibraryNotes library={document.library} />
      </div>
    );
  }
  const pdfUrl = getPdf(document);
  if (!pdfUrl) return <Notice>{t("notices.fileUnavailable")}</Notice>;
  return (
    <LazyPdfViewer
      url={pdfUrl}
      title={document.fileName || document.title}
      page={page}
      onPageChange={onPageChange}
      onSelectionAction={onSelectionAction}
      className="h-full scroll-mt-18 rounded-xl border border-border shadow-xs"
    />
  );
};

const DetailSkeleton = () => {
  const { t } = useTranslation("document");
  return (
    <div role="status">
      <span className="sr-only">{t("loading")}</span>
      <Skeleton className="mb-3 h-4 w-36" />
      <Skeleton className="mb-6 h-8 w-2/3 max-w-md" />
      <Skeleton className="mb-5 h-10 w-full" />
      <Skeleton className="h-[60vh] w-full" />
    </div>
  );
};

const DocumentDetailPage = () => {
  const { id } = useParams();
  const { t } = useTranslation("document");
  const [searchParams, setSearchParams] = useSearchParams();
  const isWide = useMediaQuery(SPLIT_QUERY);
  // Text picked in the PDF, handed to the chat: { text, autoSend }
  const [chatDraft, setChatDraft] = useState(null);

  const {
    data: document,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.document(id),
    queryFn: () => documentService.getDocumentById(id),
  });

  // ?page=N is the PDF page to show; the viewers keep it updated while reading (replace, no history)
  const pageParam = Number.parseInt(searchParams.get("page") ?? "", 10);
  const page = pageParam > 0 ? pageParam : undefined;

  const setPage = useCallback(
    (n) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("page", String(n));
          return next;
        },
        { replace: true }
      ),
    [setSearchParams]
  );

  const onSelectionAction = useCallback(
    (action, passage) => {
      const explain = action === "explain";
      setChatDraft({ text: t(explain ? "prompts.explain" : "prompts.ask", { passage }), autoSend: explain });
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("tab", "chat");
          return next;
        },
        { replace: true }
      );
    },
    [t, setSearchParams]
  );

  const clearChatDraft = useCallback(() => setChatDraft(null), []);

  if (isLoading) return <DetailSkeleton />;

  if (isError || !document) {
    const notFound = error?.status === 404 || !document;
    return (
      <div>
        <BackLink />
        <ErrorState
          title={t(notFound ? "errors.notFoundTitle" : "errors.loadTitle")}
          message={notFound ? t("errors.notFoundMessage") : error?.message}
          onRetry={notFound ? undefined : refetch}
        />
      </div>
    );
  }

  const fromLibrary = document.sourceType === "library";
  const meta = fromLibrary
    ? [
        <Link key="lib" to={`/library/${document.library?.slug || ""}`} className="inline-flex items-center gap-1 hover:text-fg">
          <Library className="size-3.5" aria-hidden="true" /> {t("meta.fromLibrary")}
        </Link>,
      ]
    : [
        document.uploadDate || document.createdAt
          ? t("meta.uploaded", { date: formatDate(document.uploadDate || document.createdAt) })
          : null,
        document.fileSize ? formatBytes(document.fileSize) : null,
      ].filter(Boolean);

  const viewerProps = { document, page, onPageChange: setPage, onSelectionAction };

  const chat = (
    <div className={cn(isWide && "grid grid-cols-[minmax(0,1fr)_26rem] items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_28rem]")}>
      {/* Only mounted on wide screens, so phones don't load a second viewer */}
      {isWide && (
        <div className="sticky top-18 h-[calc(100dvh-5.5rem)] min-h-[24rem]">
          <SplitDocument {...viewerProps} />
        </div>
      )}
      <div className={cn("min-w-0", isWide && "flex h-[calc(100dvh-5.5rem)] min-h-[24rem] flex-col")}>
        <ChatInterface draft={chatDraft} onDraftConsumed={clearChatDraft} />
      </div>
    </div>
  );

  const tabs = [
    {
      id: "content",
      label: t(fromLibrary ? "tabs.notes" : "tabs.content"),
      icon: FileText,
      content: <DocumentContent {...viewerProps} />,
    },
    { id: "chat", label: t("tabs.chat"), icon: MessageSquare, content: chat },
    { id: "ai", label: t("tabs.ai"), icon: Sparkles, content: <AIActions /> },
    { id: "flashcards", label: t("tabs.flashcards"), icon: Layers, content: <FlashcardManager documentId={id} /> },
    { id: "quizzes", label: t("tabs.quizzes"), icon: BrainCircuit, content: <QuizManager documentId={id} /> },
  ];

  return (
    <div>
      <PageHeader
        back={<BackLink />}
        title={document.title}
        description={
          meta.length
            ? meta.map((item, i) => (
                <React.Fragment key={i}>
                  {i > 0 && " · "}
                  {item}
                </React.Fragment>
              ))
            : undefined
        }
      />
      {document.status === "failed" && (
        <div className="mb-4">
          <Notice>{t("notices.noText")}</Notice>
        </div>
      )}
      <Tabs tabs={tabs} urlParam="tab" />
    </div>
  );
};

export default DocumentDetailPage;
