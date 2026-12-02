import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  MessageSquare,
  FileText,
  Layers,
  ListChecks,
  BarChart3,
  Languages,
  Upload,
  Sparkles,
  Target,
  ArrowRight,
  Clock,
} from "lucide-react";
import Logo from "../components/layout/Logo";
import { LanguageMenu, ThemeMenu } from "../components/layout/PreferenceMenus";
import { Badge, Button } from "../components/ui";
import SuggestedTopics from "../components/library/SuggestedTopics";

const FEATURES = [
  { key: "chat", icon: MessageSquare },
  { key: "summary", icon: FileText },
  { key: "flashcards", icon: Layers },
  { key: "quizzes", icon: ListChecks },
  { key: "progress", icon: BarChart3 },
  { key: "language", icon: Languages },
];

const STEPS = [
  { key: "upload", icon: Upload },
  { key: "generate", icon: Sparkles },
  { key: "practice", icon: Target },
];

const ROADMAP = ["citations", "guides", "mobile"];

// If a screenshot is missing, show the empty frame rather than a broken-image icon
const hideBrokenImage = (e) => {
  e.currentTarget.style.visibility = "hidden";
};

const LandingPage = () => {
  const { t } = useTranslation("landing");

  return (
    <div className="min-h-dvh bg-bg text-fg">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="Gobez" className="rounded-lg">
            <Logo amharic />
          </Link>
          <nav aria-label={t("nav.sections")} className="ml-6 hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#features" className="hover:text-fg">
              {t("nav.features")}
            </a>
            <a href="#how-it-works" className="hover:text-fg">
              {t("nav.howItWorks")}
            </a>
            <Link to="/library" className="hover:text-fg">
              {t("nav.library")}
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <LanguageMenu />
            <ThemeMenu />
            {/* Wrapper hides it on phones (the button's own inline-flex would override `hidden`) */}
            <span className="hidden sm:inline">
              <Button as={Link} to="/login" variant="ghost">
                {t("nav.signIn")}
              </Button>
            </span>
            <Button as={Link} to="/register" className="ml-1">
              {t("nav.getStarted")}
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center animate-in fade-in slide-in-from-bottom-2 duration-500">
            <Badge tone="primary" className="mb-6 px-3 py-1 text-sm">
              {t("hero.eyebrow")}
            </Badge>
            <h1 className="font-display text-5xl font-extrabold tracking-tight text-fg text-balance sm:text-6xl md:text-7xl">
              {t("hero.title")}{" "}
              <span className="text-primary-text">{t("hero.titleHighlight")}</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted text-pretty">
              {t("hero.subtitle")}
            </p>
            <p className="mx-auto mt-4 inline-flex max-w-xl items-center gap-2 rounded-full bg-accent-soft px-4 py-1.5 text-sm text-accent-text">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-accent" />
              {t("hero.brandNote")}
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button as={Link} to="/register" size="lg" rightIcon={ArrowRight}>
                {t("hero.primaryCta")}
              </Button>
              <Button as={Link} to="/login" size="lg" variant="secondary">
                {t("hero.secondaryCta")}
              </Button>
            </div>
          </div>

          {/* Product screenshot (light and dark versions) */}
          <div className="mx-auto mt-16 max-w-5xl animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="rounded-2xl border border-border bg-surface-2 p-2 shadow-lg">
              <div className="aspect-[16/10] overflow-hidden rounded-xl border border-border bg-surface">
                <img
                  src="/screenshots/app-light.webp"
                  alt={t("hero.imageAlt")}
                  width="1600"
                  height="1000"
                  loading="eager"
                  decoding="async"
                  onError={hideBrokenImage}
                  className="block h-full w-full object-cover object-top dark:hidden"
                />
                <img
                  src="/screenshots/app-dark.webp"
                  alt={t("hero.imageAlt")}
                  width="1600"
                  height="1000"
                  loading="eager"
                  decoding="async"
                  onError={hideBrokenImage}
                  className="hidden h-full w-full object-cover object-top dark:block"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" aria-labelledby="features-title" className="scroll-mt-20 border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 id="features-title" className="text-3xl font-semibold tracking-tight text-fg text-balance">
                {t("features.title")}
              </h2>
              <p className="mt-4 text-muted">{t("features.subtitle")}</p>
            </div>
            <ul className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ key, icon: Icon }) => (
                <li key={key} className="flex gap-4">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-fg">{t(`features.items.${key}.title`)}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(`features.items.${key}.body`)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        {/* Ready-made library */}
        <section id="library" aria-label={t("nav.library")} className="scroll-mt-20 border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-fg text-balance">{t("library.title")}</h2>
              <p className="mt-3 text-muted text-pretty">{t("library.body")}</p>
            </div>
            <SuggestedTopics count={6} />
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="steps-title" className="scroll-mt-20 border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 id="steps-title" className="text-center text-3xl font-semibold tracking-tight text-fg">
              {t("steps.title")}
            </h2>
            <ol className="mt-14 grid gap-6 md:grid-cols-3">
              {STEPS.map(({ key, icon: Icon }, index) => (
                <li key={key} className="rounded-xl border border-border bg-surface p-6 shadow-xs">
                  <div className="flex items-center gap-3">
                    <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-fg">
                      {index + 1}
                    </span>
                    <Icon className="size-5 text-primary-text" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-semibold text-fg">{t(`steps.items.${key}.title`)}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{t(`steps.items.${key}.body`)}</p>
                </li>
              ))}
            </ol>

            {/* Roadmap */}
            <div className="mx-auto mt-12 max-w-3xl rounded-xl border border-dashed border-border-strong px-6 py-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-fg">
                <Clock className="size-4 text-primary-text" aria-hidden="true" />
                {t("roadmap.title")}
              </h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {ROADMAP.map((key) => (
                  <li key={key}>
                    <Badge tone="neutral" className="px-2.5 py-1 text-sm">
                      {t(`roadmap.items.${key}`)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Call to action */}
        <section aria-labelledby="cta-title" className="border-t border-border bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
            <h2 id="cta-title" className="text-3xl font-semibold tracking-tight text-fg">
              {t("cta.title")}
            </h2>
            <p className="mt-4 text-muted">{t("cta.body")}</p>
            <Button as={Link} to="/register" size="lg" className="mt-8" rightIcon={ArrowRight}>
              {t("cta.button")}
            </Button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6">
          <Logo />
          <div className="flex items-center gap-5">
            <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
            <Link to="/privacy" className="hover:text-fg underline-offset-4 hover:underline">
              {t("footer.privacy")}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
