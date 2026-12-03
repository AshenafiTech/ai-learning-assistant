/*
 * Recovering from a stale app version.
 *
 * Pages and translations are separate files (code-split) named after their content. After a
 * deploy, a tab still running the previous version (kept by the service worker) asks for files
 * that no longer exist, and the page can't load. The fix is to switch to the newest version.
 */

const RELOADED_AT = "gobez:stale-build-reload";
const RETRY_AFTER_MS = 60 * 1000;

/** True for the errors browsers raise when a code-split file can't be loaded. */
export const isChunkLoadError = (error) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Expected a JavaScript|not a valid JavaScript MIME type/i.test(
    String(error?.message ?? error ?? "")
  );

/** Wait (up to `ms`) for a new service worker to take over, asking it to skip waiting. */
const activateNewestWorker = async (ms) => {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return;
  // Look for a newer version than the one already found (if any)
  await registration.update().catch(() => {});
  const worker = registration.waiting || registration.installing;
  if (!worker) return;
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const skipWaiting = () => worker.postMessage({ type: "SKIP_WAITING" });
    navigator.serviceWorker.addEventListener("controllerchange", done, { once: true });
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed") skipWaiting();
      if (worker.state === "activated" || worker.state === "redundant") done();
    });
    if (worker.state === "installed") skipWaiting();
  });
};

/**
 * Switch to the newest version of the app and reload. Runs at most once a minute per tab, so a
 * file that is really missing can't cause a reload loop; returns false when it didn't reload.
 * `force` (a person pressing "Reload") skips that limit.
 */
export const recoverFromStaleBuild = async ({ force = false } = {}) => {
  const last = Number(sessionStorage.getItem(RELOADED_AT) || 0);
  if (!force && Date.now() - last < RETRY_AFTER_MS) return false;
  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  try {
    await activateNewestWorker(5000);
  } catch {
    // Reload anyway: the network has the newest version
  }
  window.location.reload();
  return true;
};
