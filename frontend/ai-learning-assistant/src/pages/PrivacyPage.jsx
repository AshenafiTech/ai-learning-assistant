import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { LanguageMenu, ThemeMenu } from "../components/layout/PreferenceMenus";

const SECTIONS = ["store", "where", "ai", "deleting", "cookies"];

const PrivacyPage = () => {
  const { t } = useTranslation("legal");
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-dvh bg-bg">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3 sm:px-6">
        <Link
          to={isAuthenticated ? "/dashboard" : "/"}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("privacy.back")}
        </Link>
        <div className="flex items-center gap-1">
          <LanguageMenu />
          <ThemeMenu />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6">
        <article className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-10">
          <header className="border-b border-border pb-6">
            <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-fg">{t("privacy.title")}</h1>
            <p className="mt-2 text-muted">{t("privacy.intro")}</p>
          </header>

          <div className="mt-8 space-y-8">
            {SECTIONS.map((key) => (
              <section key={key} aria-labelledby={`privacy-${key}`} className="space-y-2">
                <h2 id={`privacy-${key}`} className="text-lg font-semibold text-fg">
                  {t(`privacy.sections.${key}.title`)}
                </h2>
                <p className="leading-relaxed text-muted">{t(`privacy.sections.${key}.body`)}</p>
                {key === "ai" && (
                  <p className="leading-relaxed text-muted">{t("privacy.sections.ai.limits")}</p>
                )}
              </section>
            ))}
          </div>
        </article>
      </main>
    </div>
  );
};

export default PrivacyPage;
