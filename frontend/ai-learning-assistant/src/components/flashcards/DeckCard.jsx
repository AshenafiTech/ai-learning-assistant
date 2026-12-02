import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BookOpen, Brain, CheckCircle2, GraduationCap, Layers, Pencil, Sparkles, Star, Trash2 } from "lucide-react";
import { cn } from "../../lib/cn";
import { timeAgo } from "../../lib/format";
import { Badge, Button, Card, Menu, Progress } from "../ui";
import { deckCounts } from "./deckStats";

/**
 * The main study action for a deck: review due cards, start new cards, or show that the deck is
 * caught up. Links to the spaced-repetition session (/review?deck=…).
 */
export const ReviewButton = ({ deck, size = "md", fullWidth = false, className }) => {
  const { t } = useTranslation("flashcards");
  const { due, fresh } = deckCounts(deck);
  const common = { size, fullWidth, className };

  if (due > 0) {
    return (
      <Button as={Link} to={`/review?deck=${deck._id}`} leftIcon={Brain} {...common}>
        {t("deck.review", { count: due })}
      </Button>
    );
  }
  if (fresh > 0) {
    return (
      <Button as={Link} to={`/review?deck=${deck._id}`} variant="soft" leftIcon={Sparkles} {...common}>
        {t("deck.studyNew")}
      </Button>
    );
  }
  return (
    <Button variant="secondary" disabled leftIcon={CheckCircle2} {...common}>
      {t("deck.caughtUp")}
    </Button>
  );
};

/**
 * One flashcard deck: counts, review status and actions (review, learn, browse, edit, delete).
 * - `title` / `subtitle`: what to call the deck (e.g. "Set from Dec 2" or the document title)
 * - `documentId`: enables the Browse link (omit when the source document was deleted)
 */
const DeckCard = ({ deck, title, subtitle, documentId, onEdit, onDelete }) => {
  const { t } = useTranslation("flashcards");
  const { due, fresh, studied, total, next } = deckCounts(deck);
  const starred = (deck.cards || []).filter((card) => card.isStarred).length;
  const percent = total ? Math.round((studied / total) * 100) : 0;

  return (
    <Card as="article" className="flex h-full flex-col p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
          <Layers className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg" title={title}>
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 truncate text-xs text-subtle">{subtitle}</p>}
        </div>
        <Menu
          label={t("deck.menuLabel", { title })}
          items={[
            { label: t("deck.edit"), icon: Pencil, onClick: () => onEdit?.(deck) },
            "divider",
            { label: t("deck.delete"), icon: Trash2, tone: "danger", onClick: () => onDelete?.(deck) },
          ]}
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <Badge>{t("deck.cards", { count: total })}</Badge>
        {due > 0 && <Badge tone="warning">{t("deck.due", { count: due })}</Badge>}
        {fresh > 0 && <Badge tone="info">{t("deck.new", { count: fresh })}</Badge>}
        {due === 0 && fresh === 0 && total > 0 && (
          <Badge tone="success" icon={CheckCircle2}>
            {t("deck.caughtUp")}
          </Badge>
        )}
        {starred > 0 && (
          <Badge tone="warning" icon={Star}>
            {t("set.starred", { count: starred })}
          </Badge>
        )}
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-muted">
          <span>{t("deck.studied")}</span>
          <span className="tabular-nums">{percent}%</span>
        </div>
        <Progress value={percent} tone="success" label={t("deck.studiedLabel", { percent })} />
        {due === 0 && next && (
          <p className="mt-2 text-xs text-subtle">{t("deck.nextReview", { time: timeAgo(next) })}</p>
        )}
      </div>

      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
        <ReviewButton deck={deck} className="col-span-2 min-w-0" />
        {total > 0 && (
          <Button
            as={Link}
            to={`/learn/${deck._id}`}
            variant="secondary"
            leftIcon={GraduationCap}
            className={cn("min-w-0", !documentId && "col-span-2")}
          >
            {t("deck.learn")}
          </Button>
        )}
        {documentId ? (
          <Button
            as={Link}
            to={`/documents/${documentId}/flashcards?set=${deck._id}`}
            variant="secondary"
            leftIcon={BookOpen}
            className={cn("min-w-0", total === 0 && "col-span-2")}
          >
            {t("deck.browse")}
          </Button>
        ) : (
          <p className="col-span-2 text-center text-xs text-subtle">{t("set.documentGone")}</p>
        )}
      </div>
    </Card>
  );
};

export default DeckCard;
