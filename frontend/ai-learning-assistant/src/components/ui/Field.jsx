import React, { useId } from "react";
import { cn } from "../../lib/cn";

const CONTROL =
  "w-full rounded-lg border border-border bg-surface text-fg placeholder:text-subtle shadow-xs " +
  "transition-[border-color,box-shadow] duration-150 hover:border-border-strong " +
  "focus:outline-none focus:border-primary focus:ring-3 focus:ring-primary/20 " +
  "disabled:opacity-60 disabled:cursor-not-allowed aria-invalid:border-danger aria-invalid:focus:ring-danger/20";

/**
 * Labelled form control with optional hint, error and leading icon.
 * `as` can be "input" (default), "textarea" or "select".
 */
const Field = ({
  label,
  hint,
  error,
  icon: Icon,
  as: Control = "input",
  id,
  className,
  controlClassName,
  labelHidden = false,
  children,
  ref,
  ...props
}) => {
  const autoId = useId();
  const controlId = id || autoId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={controlId} className={cn("block text-sm font-medium text-fg", labelHidden && "sr-only")}>
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle"
            aria-hidden="true"
          />
        )}
        <Control
          ref={ref}
          id={controlId}
          aria-invalid={error ? true : undefined}
          aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
          className={cn(
            CONTROL,
            // 16px text on touch devices stops iOS from zooming into focused fields
            Control === "textarea"
              ? "min-h-24 px-3 py-2.5 text-sm pointer-coarse:text-base leading-relaxed"
              : "h-10 pointer-coarse:h-11 px-3 text-sm pointer-coarse:text-base",
            Control === "select" && "pr-8",
            Icon && "pl-9",
            controlClassName
          )}
          {...props}
        >
          {children}
        </Control>
      </div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
};

export default Field;
