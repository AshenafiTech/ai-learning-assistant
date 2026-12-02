import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, Brain, CheckCircle2, Flame, Target } from "lucide-react";
import { formatWeekday } from "../../lib/format";
import { cn } from "../../lib/cn";
import { Badge, Button, Card } from "../ui";

/** Seven small bars: cards due per day for the coming week. */
const Forecast = ({ forecast }) => {
  const { t } = useTranslation("dashboard");
  const max = Math.max(1, ...forecast.map((d) => d.count));
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-subtle">{t("review.forecast")}</p>
      <ol className="flex h-20 items-end gap-1.5" aria-label={t("review.forecast")}>
        {forecast.map((d, i) => (
          <li key={d.day} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-[10px] tabular-nums text-subtle" aria-hidden="true">{d.count || ""}</span>
            <span
              aria-hidden="true"
              className={cn("w-full rounded-t-md", i === 0 ? "bg-primary" : "bg-primary/35", d.count === 0 && "bg-surface-3")}
              style={{ height: `${Math.max(4, (d.count / max) * 44)}px` }}
            />
            <span className="text-[10px] text-subtle" aria-hidden="true">{formatWeekday(d.day)}</span>
            <span className="sr-only">{t("review.forecastDay", { day: formatWeekday(d.day), count: d.count })}</span>
          </li>
        ))}
      </ol>
    </div>
  );
};

/** Today's spaced-repetition workload with a one-tap start. */
const TodayReviewCard = ({ review }) => {
  const { t } = useTranslation("dashboard");
  if (!review) return null;
  const ready = review.toStudyNow;
  const hasCards = ready > 0 || review.forecast?.some((d) => d.count > 0) || review.reviewedToday > 0;

  return (
    <Card className="mb-6 p-5 sm:p-6">
      <div className="flex flex-col gap-6 md:flex-row md:items-center">
        <div className="flex-1">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <Brain className="size-4 text-primary-text" aria-hidden="true" />
            {t("review.title")}
          </div>
          {ready > 0 ? (
            <>
              <p className="mt-2 font-display text-3xl font-extrabold tracking-tight text-fg">{t("review.ready", { count: ready })}</p>
              <p className="mt-1 text-sm text-muted">{t("review.breakdown", { due: review.dueNow, new: review.newAvailable })}</p>
            </>
          ) : (
            <p className="mt-2 flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-fg">
              <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
              {hasCards ? t("review.readyNone") : t("review.noCards")}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {review.streak > 0 && <Badge tone="warning" icon={Flame}>{t("review.streak", { count: review.streak })}</Badge>}
            {review.reviewedToday > 0 && <Badge tone="success" icon={CheckCircle2}>{t("review.reviewedToday", { count: review.reviewedToday })}</Badge>}
            {review.retention != null && <Badge tone="info" icon={Target}>{t("review.retention", { percent: review.retention })}</Badge>}
          </div>
          {ready > 0 ? (
            <Button as={Link} to="/review" size="lg" rightIcon={ArrowRight} className="mt-5">
              {t("review.start")}
            </Button>
          ) : !hasCards ? (
            <Button as={Link} to="/library" variant="secondary" className="mt-5">
              {t("review.browseLibrary")}
            </Button>
          ) : null}
        </div>
        {hasCards && review.forecast?.length > 0 && (
          <div className="w-full md:w-64">
            <Forecast forecast={review.forecast} />
          </div>
        )}
      </div>
    </Card>
  );
};

export default TodayReviewCard;
