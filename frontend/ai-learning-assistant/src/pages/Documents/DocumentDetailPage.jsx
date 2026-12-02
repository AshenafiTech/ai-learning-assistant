import React, { lazy, Suspense } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, BrainCircuit, ExternalLink, FileText, Layers, Library, MessageSquare, Sparkles } from "lucide-react";
import documentService from "../../services/documentService";
import { queryKeys } from "../../lib/queryClient";
import { formatBytes, formatDate } from "../../lib/format";
import { BASE_URL } from "../../utils/apiPaths";
import { Button, ErrorState, PageHeader, Skeleton, Tabs } from "../../components/ui";
import ChatInterface from "../../components/chat/ChatInterface";
import AIActions from "../../components/ai/AIActions";
import FlashcardManager from "../../components/flashcards/FlashcardManager";
import QuizManager from "../../components/quizzes/QuizManager";

const Markdown = lazy(() => import("../../components/ui/Markdown"));

const getPdfUrl = (filePath) => {
  if (!filePath) return null;
  if (/^https?:\/\//.test(filePath)) return filePath;
  return `${BASE_URL.replace(/\/$/, "")}${filePath.startsWith("/") ? "" : "/"}${filePath}`;
};

const BackLink = () => (
  <Link
    to="/documents"
    className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-muted hover:text-fg"
  >
    <ArrowLeft className="size-4" aria-hidden="true" />
    Back to Documents
  </Link>
);

const Notice = ({ children }) => (
  <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-fg">
    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
    <p>{children}</p>
  </div>
);

/** Study notes for a topic added from the library (instead of a PDF). */
const LibraryNotes = ({ library }) => (
  <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
    <div className="p-5 sm:p-7">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Markdown className="prose-base">{library.notes}</Markdown>
      </Suspense>
    </div>
    {library.source?.url && (
      <p className="border-t border-border bg-surface-2/60 px-5 py-3 text-xs text-subtle">
        Based on{" "}
        <a href={library.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-fg">
          “{library.source.title}” ({library.source.publisher})
        </a>
        , {library.source.license}. Written with AI from this source — double-check facts that matter for your exam.
      </p>
    )}
  </div>
);

const DocumentContent = ({ document }) => {
  if (document.sourceType === "library" && document.library) {
    return <LibraryNotes library={document.library} />;
  }
  const pdfUrl = getPdfUrl(document.filePath);
  const available = document.fileAvailable !== false && Boolean(pdfUrl);

  if (!available) {
    return (
      <Notice>The original file is no longer available, but you can still use AI tools on its text.</Notice>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <FileText className="size-4 shrink-0 text-subtle" aria-hidden="true" />
          <span className="truncate font-medium text-fg">{document.fileName || document.title}</span>
        </div>
        <Button
          as="a"
          href={pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
          variant="ghost"
          size="sm"
          rightIcon={ExternalLink}
        >
          <span className="hidden sm:inline">Open PDF in new tab</span>
          <span className="sm:hidden">Open PDF</span>
        </Button>
      </div>
      <iframe src={pdfUrl} title={`PDF: ${document.title}`} className="block h-[75vh] w-full bg-surface-2" allowFullScreen />
    </div>
  );
};

const DetailSkeleton = () => (
  <div aria-label="Loading document">
    <Skeleton className="mb-3 h-4 w-36" />
    <Skeleton className="mb-6 h-8 w-2/3 max-w-md" />
    <Skeleton className="mb-5 h-10 w-full" />
    <Skeleton className="h-[60vh] w-full" />
  </div>
);

const DocumentDetailPage = () => {
  const { id } = useParams();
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

  if (isLoading) return <DetailSkeleton />;

  if (isError || !document) {
    const notFound = error?.status === 404 || !document;
    return (
      <div>
        <BackLink />
        <ErrorState
          title={notFound ? "Document not found" : "Couldn't load this document"}
          message={notFound ? "It may have been deleted, or the link is wrong." : error?.message}
          onRetry={notFound ? undefined : refetch}
        />
      </div>
    );
  }

  const fromLibrary = document.sourceType === "library";
  const meta = fromLibrary
    ? [
        <Link key="lib" to={`/library/${document.library?.slug || ""}`} className="inline-flex items-center gap-1 hover:text-fg">
          <Library className="size-3.5" aria-hidden="true" /> From the Gobez library
        </Link>,
      ]
    : [
        document.uploadDate || document.createdAt ? `Uploaded ${formatDate(document.uploadDate || document.createdAt)}` : null,
        document.fileSize ? formatBytes(document.fileSize) : null,
      ].filter(Boolean);

  const tabs = [
    { id: "content", label: fromLibrary ? "Study Notes" : "Document Content", icon: FileText, content: <DocumentContent document={document} /> },
    { id: "chat", label: "AI Chat", icon: MessageSquare, content: <ChatInterface /> },
    { id: "ai", label: "AI Tools", icon: Sparkles, content: <AIActions /> },
    { id: "flashcards", label: "Study Flashcards", icon: Layers, content: <FlashcardManager documentId={id} /> },
    { id: "quizzes", label: "Practice Quizzes", icon: BrainCircuit, content: <QuizManager documentId={id} /> },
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
          <Notice>
            We couldn't extract any text from this PDF (it may be a scanned image). You can still view it, but chat,
            summaries, flashcards and quizzes need a PDF with selectable text.
          </Notice>
        </div>
      )}
      <Tabs tabs={tabs} urlParam="tab" />
    </div>
  );
};

export default DocumentDetailPage;
