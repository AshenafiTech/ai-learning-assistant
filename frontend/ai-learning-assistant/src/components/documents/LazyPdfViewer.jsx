import React, { Component, lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button, Skeleton } from "../ui";

// PDF.js is large: keep it (and its worker) out of the page bundle until a PDF is shown
const PdfViewer = lazy(() => import("./PdfViewer"));

const ViewerLoading = ({ className }) => {
  const { t } = useTranslation("document");
  return (
    <div role="status" className={cn("flex min-h-0 flex-col overflow-hidden bg-surface", className)}>
      <span className="sr-only">{t("viewer.loading")}</span>
      <div className="flex h-12 items-center gap-2 border-b border-border px-3 pointer-coarse:h-14" aria-hidden="true">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="ml-auto h-6 w-24" />
      </div>
      <div className="flex flex-1 flex-col items-center gap-3 overflow-hidden bg-surface-2 p-3">
        <Skeleton className="aspect-[1/1.3] w-full max-w-3xl" />
      </div>
    </div>
  );
};

/** Shown when the viewer code itself can't be downloaded (offline, flaky connection). */
const ViewerUnavailable = ({ url, className }) => {
  const { t } = useTranslation("document");
  return (
    <div
      role="alert"
      className={cn("flex min-h-0 flex-col items-center justify-center bg-surface px-6 py-10 text-center", className)}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-fg">{t("viewer.errorTitle")}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{t("viewer.errorMessage")}</p>
      <Button as="a" href={url} target="_blank" rel="noopener noreferrer" rightIcon={ExternalLink} className="mt-5">
        {t("viewer.openShort")}
      </Button>
    </div>
  );
};

class ViewerBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The PDF viewer, code-split. Takes the same props as `PdfViewer`. */
const LazyPdfViewer = (props) => (
  <ViewerBoundary fallback={<ViewerUnavailable url={props.url} className={props.className} />}>
    <Suspense fallback={<ViewerLoading className={props.className} />}>
      <PdfViewer {...props} />
    </Suspense>
  </ViewerBoundary>
);

export default LazyPdfViewer;
