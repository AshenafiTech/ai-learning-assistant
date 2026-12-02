import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { LogoMark } from "../../components/layout/Logo";
import { LanguageMenu, ThemeMenu } from "../../components/layout/PreferenceMenus";

/** Centered card layout shared by the sign-in and registration pages. */
const AuthLayout = ({ title, subtitle, children, footer }) => {
  const { t } = useTranslation("auth");
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:text-fg"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("backHome")}
        </Link>
        <div className="flex items-center gap-1">
          <LanguageMenu />
          <ThemeMenu />
        </div>
      </header>

      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:items-center sm:pt-0">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <Link to="/" aria-label="Gobez" className="inline-flex rounded-xl">
              <LogoMark className="size-11" />
            </Link>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight text-fg">{title}</h1>
            {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          </div>
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
};

export default AuthLayout;
