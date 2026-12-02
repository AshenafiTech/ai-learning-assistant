import React, { useContext } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, FileText, Quote, X } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button } from "../ui";
import { CitationContext, useSourceLabel } from "./citationUtils";

/** Inline citation chip rendered in place of an [S2] marker. */
export const CitationChip = ({ id }) => {
  const context = useContext(CitationContext);
  const label = useSourceLabel();
  const { t } = useTranslation("chat");
  const source = context?.sources.get(id);
  if (!source) return null; // a marker for an excerpt that doesn't exist: hide it
  const active = context.active === id;
  return (
    <button
      type="button"
      onClick={() => context.onSelect(active ? null : id)}
      aria-pressed={active}
      aria-label={source.page ? t("sources.openPage", { page: source.page }) : t("sources.openSource", { n: id.slice(1) })}
      className={cn(
        "not-prose mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 align-[0.1em] text-[11px] font-semibold tabular-nums leading-none transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
        active ? "bg-primary text-primary-fg" : "bg-primary-soft text-primary-text hover:bg-primary/20"
      )}
    >
      {label(source, id)}
    </button>
  );
};

/** The quote behind the selected citation, with a jump to its page. */
export const SourceCard = ({ id, source, onClose, onShowPage, canShowPage }) => {
  const { t } = useTranslation("chat");
  return (
    <div className="mt-3 rounded-lg border border-border bg-surface-2/70 p-3 text-sm" role="region" aria-label={t("sources.cardLabel")}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Quote className="size-3.5" aria-hidden="true" />
          {source.page ? t("sources.fromPage", { page: source.page }) : t("sources.fromSource", { n: id.slice(1) })}
        </span>
        <Button variant="ghost" size="icon-sm" aria-label={t("sources.close")} onClick={onClose}>
          <X className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      {source.quote ? (
        <blockquote className="border-l-2 border-primary/50 pl-3 text-[13px] leading-relaxed text-fg">“{source.quote}”</blockquote>
      ) : (
        <p className="text-xs text-subtle">{t("sources.noQuote")}</p>
      )}
      {canShowPage && source.page && (
        <Button variant="secondary" size="sm" className="mt-3" leftIcon={BookOpen} onClick={() => onShowPage(source.page)}>
          {t("sources.showPage", { page: source.page })}
        </Button>
      )}
    </div>
  );
};

/** "Sources: p. 2 · p. 5" row under an answer. */
export const SourceList = ({ ids }) => {
  const { t } = useTranslation("chat");
  if (!ids.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-subtle">
      <FileText className="size-3.5" aria-hidden="true" />
      <span className="mr-0.5">{t("sources.title")}</span>
      {ids.map((id) => (
        <CitationChip key={id} id={id} />
      ))}
    </div>
  );
};
