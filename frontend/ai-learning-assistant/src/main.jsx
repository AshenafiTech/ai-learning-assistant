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

// Load the saved/browser language before first render so the UI doesn't flash in English
await setLanguage(detectLanguage());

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
