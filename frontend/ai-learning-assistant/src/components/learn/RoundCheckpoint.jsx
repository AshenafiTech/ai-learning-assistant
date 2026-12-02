import React, { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Flag, RotateCcw } from "lucide-react";
import { Badge, Button, Card, Progress } from "../ui";

/** Between rounds: how far along the student is, and the round's cards to glance over. */
const RoundCheckpoint = ({ round, learned, total, items, onContinue }) => {
  const { t } = useTranslation("learn");
  const continueRef = useRef(null);
  useEffect(() => continueRef.current?.focus({ preventScroll: true }), []);
  return (
    <Card className="p-5 sm:p-7 animate-in fade-in-0 duration-200 motion-reduce:animate-none">
      <div className="text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-success-soft text-success">
          <Flag className="size-6" aria-hidden="true" />
        </div>
        <h2 className="mt-3 font-display text-xl font-extrabold tracking-tight text-fg">{t("checkpoint.title", { n: round })}</h2>
        <p className="mt-1 text-sm tabular-nums text-muted">{t("checkpoint.learned", { learned, count: total })}</p>
        <Progress value={learned} max={total} tone="success" label={t("progress.learnedLabel")} className="mx-auto mt-4 max-w-sm" />
        <Button size="lg" rightIcon={ArrowRight} ref={continueRef} onClick={onContinue} className="mt-6 w-full sm:w-auto sm:min-w-44">
          {t("checkpoint.continue")}
        </Button>
      </div>

      <h3 className="mt-8 text-xs font-medium uppercase tracking-wide text-subtle">{t("checkpoint.listLabel")}</h3>
      <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-fg wrap-break-word">{item.prompt}</p>
              <p className="mt-0.5 text-sm text-muted wrap-break-word">{item.target}</p>
            </div>
            {item.misses > 0 && (
              <Badge tone="warning" icon={RotateCcw} className="shrink-0">
                {t("again")}
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
};

export default RoundCheckpoint;
