import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Upload, MessageSquare, Layers } from "lucide-react";
import { Button, Card } from "../ui";
import SuggestedTopics from "../library/SuggestedTopics";

const STEPS = [
  { icon: Upload, title: "step1Title", body: "step1Body" },
  { icon: MessageSquare, title: "step2Title", body: "step2Body" },
  { icon: Layers, title: "step3Title", body: "step3Body" },
];

/** First-run guide for users without documents. */
const Onboarding = ({ name }) => {
  const { t } = useTranslation("dashboard");
  return (
    <Card className="p-6 sm:p-8">
      <h2 className="text-xl font-semibold tracking-tight text-fg">{t("onboarding.title", { name })}</h2>
      <p className="mt-1.5 text-sm text-muted">{t("onboarding.description")}</p>

      <ol className="mt-6 grid gap-4 sm:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, body }, index) => (
          <li key={title} className="rounded-xl border border-border bg-surface-2/60 p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="text-xs font-medium text-subtle">{index + 1} / 3</span>
            </div>
            <h3 className="mt-3 text-sm font-semibold text-fg">{t(`onboarding.${title}`)}</h3>
            <p className="mt-1 text-sm text-muted">{t(`onboarding.${body}`)}</p>
          </li>
        ))}
      </ol>

      <Button as={Link} to="/documents?upload=1" leftIcon={Upload} size="lg" className="mt-6">
        {t("onboarding.cta")}
      </Button>

      <SuggestedTopics className="mt-8 border-t border-border pt-6" />
    </Card>
  );
};

export default Onboarding;
