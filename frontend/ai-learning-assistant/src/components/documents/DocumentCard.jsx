import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FileText, Library, Layers, ListChecks, Trash2, ExternalLink, AlertTriangle, Loader2 } from "lucide-react";
import { Badge, Card, Menu } from "../ui";
import { formatBytes, timeAgo } from "../../lib/format";

/**
 * Document tile. The whole card is a link (stretched over the card); the overflow menu
 * sits above it so it stays clickable and keyboard-reachable.
 */
const DocumentCard = ({ document, onDelete }) => {
  const { t } = useTranslation("documents");
  const to = `/documents/${document._id}`;
  const uploaded = document.uploadDate || document.createdAt;
  const flashcardSets = document.flashcardSetCount ?? document.flashcardCount ?? 0;
  const quizzes = document.quizCount ?? 0;
  // Library topics have no uploaded file: say where they came from instead of an internal file name
  const fromLibrary = document.sourceType === "library";
  const Icon = fromLibrary ? Library : FileText;

  return (
    <Card as="article" interactive className="relative flex h-full flex-col p-4 focus-within:border-primary">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 pr-8">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg">
            <Link to={to} className="outline-none after:absolute after:inset-0 after:rounded-xl" title={document.title}>
              {document.title}
            </Link>
          </h3>
          {fromLibrary ? (
            <p className="mt-0.5 truncate text-xs text-subtle">{t("card.fromLibrary")}</p>
          ) : (
            <p className="mt-0.5 truncate text-xs text-subtle" title={document.fileName}>
              {[document.fileName, formatBytes(document.fileSize)].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>
      </div>

      <div className="absolute right-2 top-2 z-10">
        <Menu
          label={t("card.menuLabel", { title: document.title })}
          items={[
            { label: t("common:actions.open"), icon: ExternalLink, to },
            "divider",
            { label: t("common:actions.delete"), icon: Trash2, tone: "danger", onClick: () => onDelete(document) },
          ]}
        />
      </div>

      {(document.status === "failed" || document.status === "processing") && (
        <div className="mt-3">
          {document.status === "failed" ? (
            <Badge tone="danger" icon={AlertTriangle}>
              {t("card.statusFailed")}
            </Badge>
          ) : (
            <Badge tone="info" icon={Loader2}>
              {t("card.statusProcessing")}
            </Badge>
          )}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Layers className="size-3.5 text-subtle" aria-hidden="true" />
          {t("card.flashcardSets", { count: flashcardSets })}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ListChecks className="size-3.5 text-subtle" aria-hidden="true" />
          {t("card.quizzes", { count: quizzes })}
        </span>
      </div>
      {uploaded && (
        <p className="mt-3 border-t border-border pt-3 text-xs text-subtle">
          {t(fromLibrary ? "card.added" : "card.uploaded", { time: timeAgo(uploaded) })}
        </p>
      )}
    </Card>
  );
};

export default DocumentCard;
