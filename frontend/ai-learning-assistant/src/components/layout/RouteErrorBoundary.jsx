import React, { Component } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "../ui";
import { isChunkLoadError, recoverFromStaleBuild } from "../../lib/staleBuild";

const PageLoadError = ({ updated }) => {
  const { t } = useTranslation("common");
  return (
    <div role="alert" className="flex min-h-dvh flex-col items-center justify-center bg-bg px-6 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </div>
      <h1 className="text-lg font-semibold text-fg">{t(updated ? "errors.pageLoad.title" : "errors.title")}</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{t(updated ? "errors.pageLoad.body" : "errors.generic")}</p>
      <Button className="mt-6" leftIcon={RefreshCw} onClick={() => recoverFromStaleBuild({ force: true })}>
        {t("errors.pageLoad.reload")}
      </Button>
    </div>
  );
};

/**
 * Catches a page that fails to load or render, instead of leaving a blank screen. A page file
 * that can't be downloaded usually means Gobez was updated: switch to the new version right away.
 * `resetKey` (the current path) clears the error when the person navigates elsewhere.
 */
class RouteErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    if (isChunkLoadError(error)) recoverFromStaleBuild();
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <PageLoadError updated={isChunkLoadError(this.state.error)} />;
  }
}

export default RouteErrorBoundary;
