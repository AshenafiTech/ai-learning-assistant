import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Menu as MenuIcon, X, User, LogOut, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { cn } from "../../lib/cn";
import { Avatar, Button, Menu } from "../ui";
import Sidebar, { NavList } from "./Sidebar";
import Logo from "./Logo";
import { LanguageMenu, ThemeMenu } from "./PreferenceMenus";

const COLLAPSED_KEY = "sidebarCollapsed";

/** Mobile navigation drawer (native <dialog>: focus trap + Escape for free). */
const MobileNav = ({ open, onClose }) => {
  const { t } = useTranslation("common");
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={t("nav.main")}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-border bg-surface p-0 text-fg backdrop:bg-black/50 open:animate-in open:slide-in-from-left open:duration-200"
    >
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <Logo />
        <Button variant="ghost" size="icon-sm" aria-label={t("nav.closeMenu")} onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <nav className="p-3">
        <NavList onNavigate={onClose} />
      </nav>
    </dialog>
  );
};

/** Account menu in the header. */
const UserMenu = () => {
  const { t } = useTranslation("common");
  const { user, logout } = useAuth();
  return (
    <Menu
      label={t("userMenu.label")}
      trigger={(props) => (
        <button
          type="button"
          aria-label={t("userMenu.label")}
          className="flex items-center gap-2.5 rounded-full p-0.5 pr-2 hover:bg-surface-2 md:rounded-lg md:pr-3"
          {...props}
        >
          <Avatar name={user?.username} size="sm" />
          <span className="hidden max-w-36 truncate text-sm font-medium text-fg md:block">{user?.username}</span>
        </button>
      )}
      items={[
        { label: t("userMenu.profile"), icon: User, to: "/profile" },
        { label: t("nav.privacy"), icon: ShieldCheck, to: "/privacy" },
        "divider",
        { label: t("userMenu.logout"), icon: LogOut, onClick: () => logout() },
      ]}
    />
  );
};

/** Shell for signed-in pages: sidebar (desktop), drawer (mobile), header, content. */
const AppLayout = ({ children }) => {
  const { t } = useTranslation("common");
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");

  // On navigation: move focus to the new page (screen readers) and return to the top.
  // The drawer closes itself through NavList's onNavigate.
  useEffect(() => {
    document.getElementById("main")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      localStorage.setItem(COLLAPSED_KEY, value ? "0" : "1");
      return !value;
    });
  };

  return (
    <div className="min-h-dvh bg-bg">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-fg focus:shadow-lg"
      >
        {t("skipToContent")}
      </a>

      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className={cn("flex min-h-dvh flex-col transition-[padding] duration-200", collapsed ? "lg:pl-[72px]" : "lg:pl-60")}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-bg/85 px-3 backdrop-blur-md sm:px-5">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label={t("nav.openMenu")}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <MenuIcon className="size-5" aria-hidden="true" />
          </Button>
          <Link to="/dashboard" className="lg:hidden" aria-label={t("appName")}>
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <LanguageMenu />
            <ThemeMenu />
            <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
            <UserMenu />
          </div>
        </header>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
