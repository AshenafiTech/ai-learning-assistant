import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import { detectLanguage, setLanguage } from "./i18n";
import { queryClient } from "./lib/queryClient";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import AppToaster from "./components/layout/AppToaster.jsx";
import PwaUpdatePrompt from "./components/layout/PwaUpdatePrompt.jsx";
import App from "./App.jsx";
import { isChunkLoadError, recoverFromStaleBuild } from "./lib/staleBuild";

// After a deploy, a tab still on the previous version can't download files that no longer
// exist: switch to the new version instead of leaving a broken page
window.addEventListener("vite:preloadError", () => recoverFromStaleBuild());
window.addEventListener("unhandledrejection", (event) => {
  if (isChunkLoadError(event.reason)) recoverFromStaleBuild();
});

// Load the saved/browser language before first render so the UI doesn't flash in English.
// If its translations can't be downloaded, get the newest version, or else start in English
// (the built-in language) for now without changing the saved choice.
try {
  await setLanguage(detectLanguage());
} catch (error) {
  if (isChunkLoadError(error)) await recoverFromStaleBuild();
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <AppToaster />
            <PwaUpdatePrompt />
            <App />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>
);
