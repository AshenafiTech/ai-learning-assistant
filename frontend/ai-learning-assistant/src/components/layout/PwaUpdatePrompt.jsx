import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useRegisterSW } from "virtual:pwa-register/react";
import { RefreshCw, X } from "lucide-react";
import { Button } from "../ui";

// If the new version hasn't taken over and reloaded the page by then, reload anyway
const RELOAD_FALLBACK_MS = 3000;

/** Shows a small banner when a new version of the app is ready, so updates never interrupt a study session. */
const PwaUpdatePrompt = () => {
  const { t } = useTranslation("common");
  const [updating, setUpdating] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for updates every hour while the app stays open
      if (registration) setInterval(() => registration.update(), 60 * 60 * 1000);
    },
  });

  // A page the service worker doesn't control (opened with a hard refresh while another tab still
  // runs the old version) came straight from the network, so it already runs the newest code.
  // Activating the waiting worker never reloads such a page, so there is nothing to offer here;
  // the new version takes over by itself once the old tabs close.
  const controlled = Boolean(navigator.serviceWorker?.controller);

  const update = async () => {
    setUpdating(true);
    const registration = await navigator.serviceWorker?.getRegistration();
    // Another tab already switched to the new version: reloading picks it up
    if (!registration?.waiting) {
      window.location.reload();
      return;
    }
    // Activates the new version; the page reloads once it takes control
    await updateServiceWorker(true);
    setTimeout(() => window.location.reload(), RELOAD_FALLBACK_MS);
  };

  if (!needRefresh || !controlled) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-surface p-3 shadow-lg animate-in slide-in-from-bottom-4 fade-in-0"
    >
      <RefreshCw className="size-5 shrink-0 text-primary-text" aria-hidden="true" />
      <p className="flex-1 text-sm text-fg">{t("pwa.updateReady")}</p>
      <Button size="sm" onClick={update} loading={updating}>
        {t("pwa.reload")}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("actions.close")}
        onClick={() => setNeedRefresh(false)}
        disabled={updating}
      >
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
};

export default PwaUpdatePrompt;
