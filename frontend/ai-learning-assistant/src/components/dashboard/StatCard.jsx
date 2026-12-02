import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "../../lib/cn";

const TONES = {
  primary: "bg-primary-soft text-primary-text",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
};

/** Dashboard metric that links to the related page. */
const StatCard = ({ to, icon: Icon, label, value, hint, tone = "primary" }) => (
  <Link
    to={to}
    className={cn(
      "group flex flex-col gap-2 rounded-xl border border-border bg-surface p-3.5 shadow-xs sm:gap-3 sm:p-4",
      "transition-[border-color,box-shadow] duration-150 hover:border-border-strong hover:shadow-sm"
    )}
  >
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-medium leading-tight text-muted">{label}</span>
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TONES[tone])}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
    </div>
    <div className="text-xl font-semibold tracking-tight text-fg tabular-nums sm:text-2xl">{value}</div>
    <div className="flex items-end justify-between gap-2 text-xs text-subtle">
      <span className="line-clamp-2">{hint}</span>
      <ChevronRight
        className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </div>
  </Link>
);

export default StatCard;
