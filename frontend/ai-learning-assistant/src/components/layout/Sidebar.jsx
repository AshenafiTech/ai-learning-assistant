import React from "react";
import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LayoutDashboard, Library, FileText, Layers, ListChecks, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { cn } from "../../lib/cn";
import Logo from "./Logo";

const NAV_ITEMS = [
  { to: "/dashboard", icon: LayoutDashboard, key: "dashboard" },
  { to: "/library", icon: Library, key: "library" },
  { to: "/documents", icon: FileText, key: "documents" },
  { to: "/flashcards", icon: Layers, key: "flashcards" },
  { to: "/quizzes", icon: ListChecks, key: "quizzes" },
];

/** Navigation links; used by both the desktop sidebar and the mobile drawer. */
export const NavList = ({ collapsed = false, onNavigate }) => {
  const { t } = useTranslation("common");
  return (
    <ul className="space-y-1">
      {NAV_ITEMS.map(({ to, icon: Icon, key }) => (
        <li key={to}>
          <NavLink
            to={to}
            onClick={onNavigate}
            title={collapsed ? t(`nav.${key}`) : undefined}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                collapsed && "justify-center px-0",
                isActive ? "bg-primary-soft text-primary-text" : "text-muted hover:bg-surface-2 hover:text-fg"
              )
            }
          >
            <Icon className="size-[18px] shrink-0" aria-hidden="true" />
            <span className={cn(collapsed && "sr-only")}>{t(`nav.${key}`)}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  );
};

/** Desktop sidebar (lg and up), collapsible to icons. */
const Sidebar = ({ collapsed, onToggleCollapsed }) => {
  const { t } = useTranslation("common");
  return (
    <aside
      className={cn(
        "hidden lg:flex fixed inset-y-0 left-0 z-30 flex-col border-r border-border bg-surface transition-[width] duration-200",
        collapsed ? "w-[72px]" : "w-60"
      )}
    >
      <div className={cn("flex h-14 items-center border-b border-border", collapsed ? "justify-center" : "px-5")}>
        <Link to="/dashboard" aria-label={t("appName")} className="rounded-lg">
          <Logo collapsed={collapsed} />
        </Link>
      </div>
      <nav aria-label={t("nav.main")} className={cn("flex-1 overflow-y-auto py-4", collapsed ? "px-3" : "px-3")}>
        <NavList collapsed={collapsed} />
      </nav>
      <div className={cn("border-t border-border p-3", collapsed && "flex justify-center")}>
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
          title={collapsed ? t("nav.expand") : t("nav.collapse")}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg"
        >
          {collapsed ? (
            <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose className="size-[18px]" aria-hidden="true" />
              <span>{t("nav.collapse")}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
