import React from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn";
import { PageLink } from "./StudyGuide";

// One colour per branch, from the theme's tokens (they adapt to light and dark)
const BRANCH_TONES = [
  "border-primary bg-primary-soft text-primary-text",
  "border-accent bg-accent-soft text-accent-text",
  "border-success bg-success-soft text-success",
  "border-info bg-info-soft text-info",
  "border-warning bg-warning-soft text-warning",
  "border-danger bg-danger-soft text-danger",
];

/**
 * Mind map: the central topic, then one card per branch with its sub-topics and details.
 * Built from nested lists, so it reads in order with a screen reader and fits phone screens.
 */
const MindMap = ({ map }) => {
  const { t } = useTranslation("tools");
  return (
    <figure aria-label={t("mindmap.label", { topic: map.central })} className="text-sm">
      <div className="flex flex-col items-center">
        <p className="rounded-2xl bg-fg px-5 py-3 text-center font-display text-lg font-extrabold text-bg">{map.central}</p>
        <span className="h-5 w-px bg-border-strong" aria-hidden="true" />
      </div>
      <ul className="grid gap-3 border-t border-border-strong pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {map.branches.map((branch, i) => {
          const tone = BRANCH_TONES[i % BRANCH_TONES.length];
          return (
            <li key={i} className={cn("rounded-xl border-l-4 bg-surface p-3.5 shadow-xs ring-1 ring-border", tone.split(" ")[0])}>
              <p className="flex items-start font-semibold text-fg">
                <span className={cn("mr-2 mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs tabular-nums", tone.split(" ").slice(1).join(" "))}>
                  {i + 1}
                </span>
                <span className="flex-1">{branch.label}</span>
                <PageLink page={branch.page} />
              </p>
              {branch.children.length > 0 && (
                <ul className="mt-2 space-y-1.5 border-l border-border pl-3">
                  {branch.children.map((child, j) => (
                    <li key={j} className="text-fg">
                      {child.label}
                      {child.details.length > 0 && (
                        <ul className="mt-0.5 space-y-0.5 pl-3 text-xs text-muted">
                          {child.details.map((detail, k) => (
                            <li key={k} className="before:mr-1.5 before:text-subtle before:content-['·']">
                              {detail}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </figure>
  );
};

export default MindMap;
