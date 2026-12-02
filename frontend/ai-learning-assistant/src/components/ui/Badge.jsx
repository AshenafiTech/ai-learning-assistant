import React from "react";
import { cn } from "../../lib/cn";

const TONES = {
  neutral: "bg-surface-2 text-muted border-border",
  primary: "bg-primary-soft text-primary-text border-transparent",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
  info: "bg-info-soft text-info border-transparent",
};

const Badge = ({ tone = "neutral", icon: Icon, className, children, ...props }) => (
  <span
    className={cn(
      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
      TONES[tone],
      className
    )}
    {...props}
  >
    {Icon && <Icon className="size-3.5" aria-hidden="true" />}
    {children}
  </span>
);

export default Badge;
