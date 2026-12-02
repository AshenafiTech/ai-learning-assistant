import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import Button from "./Button";

/** Placeholder block shown while content loads. */
export const Skeleton = ({ className }) => (
  <div aria-hidden="true" className={cn("animate-pulse rounded-lg bg-surface-3/70", className)} />
);

/** Determinate progress bar. */
export const Progress = ({ value = 0, max = 100, label, tone = "primary", className }) => {
  const pct = max ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const bar = { primary: "bg-primary", success: "bg-success", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-3", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-300", bar)} style={{ width: `${pct}%` }} />
    </div>
  );
};

/** Friendly empty state with an optional call to action. */
export const EmptyState = ({ icon: Icon, title, description, action, className }) => (
  <div
    className={cn(
      "flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center",
      className
    )}
  >
    {Icon && (
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
        <Icon className="size-6" aria-hidden="true" />
      </div>
    )}
    <h3 className="text-base font-semibold text-fg">{title}</h3>
    {description && <p className="mt-1.5 max-w-sm text-sm text-muted">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

/** Error state with a retry button. */
export const ErrorState = ({ title, message, onRetry, className }) => {
  const { t } = useTranslation("common");
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-border bg-surface px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-fg">{title || t("errors.title")}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{message || t("errors.generic")}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-5" leftIcon={RotateCcw} onClick={onRetry}>
          {t("actions.retry")}
        </Button>
      )}
    </div>
  );
};

/** Page title row with optional description, back link and actions. */
export const PageHeader = ({ title, description, actions, back, className }) => (
  <div className={cn("mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
    <div className="min-w-0">
      {back}
      <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/** Round avatar with the first letter of a name. */
export const Avatar = ({ name = "", size = "md", className }) => {
  const sizes = { sm: "size-8 text-sm", md: "size-10 text-base", lg: "size-16 text-2xl" };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary-text",
        sizes[size],
        className
      )}
    >
      {(name.trim()[0] || "?").toUpperCase()}
    </span>
  );
};
