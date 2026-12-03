import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, Clock, Layers, ListChecks } from "lucide-react";
import { Badge, Card } from "../ui";

// Accent colour per level, so the library scans quickly
const AUDIENCE_TONE = { "high-school": "info", university: "primary", general: "success" };

/** A library topic as a card that links to its page. `added`: the user already has it in their documents. */
const TopicCard = ({ topic, compact = false, added = false }) => {
  const { t } = useTranslation("library");
  return (
    <Card as="article" interactive className="relative flex h-full flex-col p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={AUDIENCE_TONE[topic.audience]}>{t(`audiences.${topic.audience}`)}</Badge>
        <span className="text-xs font-medium text-subtle">{topic.subject}</span>
        {added && (
          <Badge tone="success" icon={Check} className="ml-auto">
            {t("card.added")}
          </Badge>
        )}
      </div>
      <h3 className="mt-3 text-base font-semibold leading-snug text-fg">
        {/* The link covers the whole card */}
        <Link to={`/library/${topic.slug}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring">
          {topic.title}
        </Link>
      </h3>
      {!compact && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{topic.summary}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-xs text-subtle">
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" aria-hidden="true" />
          {t("minutes", { count: topic.estimatedMinutes })}
        </span>
        <span className="inline-flex items-center gap-1">
          <Layers className="size-3.5" aria-hidden="true" />
          {topic.cardCount}
        </span>
        <span className="inline-flex items-center gap-1">
          <ListChecks className="size-3.5" aria-hidden="true" />
          {topic.questionCount}
        </span>
        <span className="sr-only">{t("includes", { cards: topic.cardCount, questions: topic.questionCount })}</span>
      </div>
    </Card>
  );
};

export default TopicCard;
