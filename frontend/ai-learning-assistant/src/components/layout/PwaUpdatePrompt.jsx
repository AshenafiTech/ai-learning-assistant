import React from "react";
import { useTranslation } from "react-i18next";
import { useRegisterSW } from "virtual:pwa-register/react";
import { RefreshCw, X } from "lucide-react";
import { Button } from "../ui";

/** Shows a small banner when a new version of the app is ready, so updates never interrupt a study session. */
const PwaUpdatePrompt = () => {
  const { t } = useTranslation("common");
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for updates every hour while the app stays open
      if (registration) setInterval(() => registration.update(), 60 * 60 * 1000);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-lg animate-in slide-in-from-bottom-4 fade-in-0"
    >
      <RefreshCw className="size-5 shrink-0 text-primary-text" aria-hidden="true" />
      <p className="flex-1 text-sm text-fg">{t("pwa.updateReady")}</p>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>
        {t("pwa.reload")}
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label={t("actions.close")} onClick={() => setNeedRefresh(false)}>
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
};

export default PwaUpdatePrompt;
