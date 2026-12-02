import React from "react";
import { Toaster } from "react-hot-toast";

/** Toasts styled with the design tokens (works in light and dark). */
const AppToaster = () => (
  <Toaster
    position="top-center"
    toastOptions={{
      duration: 4000,
      className: "!bg-surface !text-fg !border !border-border !shadow-lg !rounded-xl !text-sm",
      success: { iconTheme: { primary: "var(--success)", secondary: "var(--surface)" } },
      error: { iconTheme: { primary: "var(--danger)", secondary: "var(--surface)" }, duration: 6000 },
    }}
  />
);

export default AppToaster;
