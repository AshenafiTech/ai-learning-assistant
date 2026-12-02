import React from "react";
import { cn } from "../../lib/cn";

/** Gobez mark: a rounded "G" on violet with a sunrise-orange dot. */
export const LogoMark = ({ className }) => (
  <svg viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} aria-hidden="true">
    <rect width="32" height="32" rx="10" fill="var(--primary)" />
    <path
      d="M21.6 11.4 A7.4 7.4 0 1 0 23.4 16.6 H17"
      fill="none"
      stroke="#fff"
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="24.4" cy="8" r="2.7" fill="var(--accent)" />
  </svg>
);

/**
 * Gobez logo. `amharic` adds the ጎበዝ lockup (used on the landing page).
 */
const Logo = ({ collapsed = false, amharic = false, className }) => (
  <span className={cn("inline-flex items-center gap-2.5 text-fg", className)}>
    <LogoMark />
    {!collapsed && (
      <span className="flex items-baseline gap-1.5 font-display text-[1.2rem] font-extrabold leading-none tracking-tight">
        Gobez
        {amharic && (
          <span lang="am" className="text-sm font-semibold text-subtle">
            ጎበዝ
          </span>
        )}
      </span>
    )}
  </span>
);

export default Logo;
