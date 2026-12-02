import React, { Suspense } from "react";
import { Link, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/AuthContext";
import { Button, PageSpinner } from "../ui";
import AppLayout from "./AppLayout";
import Logo from "./Logo";
import { LanguageMenu, ThemeMenu } from "./PreferenceMenus";

/** Minimal header + content for pages visitors can open without an account. */
const VisitorShell = ({ children }) => {
  const { t } = useTranslation("library");
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-20 border-b border-border bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
          <Link to="/" aria-label="Gobez" className="rounded-lg">
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <LanguageMenu />
            <ThemeMenu />
            <span className="hidden sm:inline">
              <Button as={Link} to="/login" variant="ghost">
                {t("public.signIn")}
              </Button>
            </span>
            <Button as={Link} to="/register">
              {t("public.getStarted")}
            </Button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {children}
      </main>
    </div>
  );
};

/**
 * Layout for pages that work signed in or out (the library):
 * signed-in users see the normal app shell, visitors a light public header.
 */
const PublicOrAppLayout = () => {
  const { isAuthenticated } = useAuth();
  const Shell = isAuthenticated ? AppLayout : VisitorShell;
  return (
    <Shell>
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </Shell>
  );
};

export default PublicOrAppLayout;
