import React from "react";
import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import reviewService from "../../services/reviewService";
import { queryKeys } from "../../lib/queryClient";
import { Flag, LayoutDashboard, Library, FileText, GraduationCap, Layers, ListChecks, PanelLeftClose, PanelLeftOpen, Repeat } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { cn } from "../../lib/cn";
import Logo from "./Logo";

const NAV_ITEMS = [
  { to: "/dashboard", icon: LayoutDashboard, key: "dashboard" },
  { to: "/prep", icon: GraduationCap, key: "prep" },
  { to: "/review", icon: Repeat, key: "review", badge: "review" },
  { to: "/library", icon: Library, key: "library" },
  { to: "/documents", icon: FileText, key: "documents" },
  { to: "/flashcards", icon: Layers, key: "flashcards" },
  { to: "/quizzes", icon: ListChecks, key: "quizzes" },
];
// Only for admins (ADMIN_EMAILS on the API)
const ADMIN_ITEMS = [{ to: "/admin/reports", icon: Flag, key: "adminReports" }];

/** Navigation links; used by both the desktop sidebar and the mobile drawer. */
export const NavList = ({ collapsed = false, onNavigate }) => {
  const { t } = useTranslation("common");
  // Cards ready to study, shown as a badge on "Review"
  const { data: stats } = useQuery({
    queryKey: queryKeys.reviewStats,
    queryFn: reviewService.getStats,
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
  const reviewCount = stats?.toStudyNow || 0;
  const { user } = useAuth();
  const items = user?.isAdmin ? [...NAV_ITEMS, ...ADMIN_ITEMS] : NAV_ITEMS;

  return (
    <ul className="space-y-1">
      {items.map(({ to, icon: Icon, key, badge }) => (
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
            <span className="relative shrink-0">
              <Icon className="size-[18px]" aria-hidden="true" />
              {badge && reviewCount > 0 && collapsed && (
                <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 size-2.5 rounded-full bg-accent ring-2 ring-surface" />
              )}
            </span>
            <span className={cn(collapsed && "sr-only")}>{t(`nav.${key}`)}</span>
            {badge && reviewCount > 0 && (
              <span className={cn("ml-auto rounded-full bg-accent px-1.5 text-xs font-semibold tabular-nums text-white", collapsed && "sr-only")}>
                {reviewCount > 99 ? "99+" : reviewCount}
                <span className="sr-only"> — {t("nav.reviewDue", { count: reviewCount })}</span>
              </span>
            )}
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
