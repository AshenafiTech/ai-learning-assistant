import React, { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MoreHorizontal } from "lucide-react";
import { cn } from "../../lib/cn";
import Button from "./Button";

/**
 * Dropdown menu (WAI-ARIA menu button). Keyboard: Enter/Space/ArrowDown opens,
 * arrows move, Escape closes and returns focus to the trigger.
 * - `items`: [{ label, icon?, onClick?, to?, tone?: "danger", disabled? } | "divider"]
 * - `label`: accessible name for the default "…" trigger, or pass `trigger` (render function
 *   receiving trigger props) for a custom trigger.
 */
const Menu = ({ items, label = "More actions", trigger, align = "end", className }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuId = useId();

  const focusItem = (index) => {
    const nodes = rootRef.current?.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])');
    if (!nodes?.length) return;
    nodes[(index + nodes.length) % nodes.length].focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    requestAnimationFrame(() => focusItem(0));
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) rootRef.current?.querySelector('[aria-haspopup="menu"]')?.focus();
  };

  const onMenuKeyDown = (e) => {
    const nodes = [...rootRef.current.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
    const index = nodes.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); focusItem(index + 1); }
    if (e.key === "ArrowUp") { e.preventDefault(); focusItem(index - 1); }
    if (e.key === "Home") { e.preventDefault(); focusItem(0); }
    if (e.key === "End") { e.preventDefault(); focusItem(nodes.length - 1); }
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "Tab") close(false);
  };

  const triggerProps = {
    "aria-haspopup": "menu",
    "aria-expanded": open,
    "aria-controls": open ? menuId : undefined,
    onClick: (e) => {
      e.preventDefault();
      e.stopPropagation();
      setOpen((v) => !v);
    },
    onKeyDown: (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
    },
  };

  return (
    <div ref={rootRef} className={cn("relative inline-block", className)}>
      {trigger ? (
        trigger(triggerProps)
      ) : (
        <Button variant="ghost" size="icon-sm" aria-label={label} {...triggerProps}>
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </Button>
      )}
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={cn(
            "absolute z-40 mt-1 min-w-44 rounded-xl border border-border bg-surface p-1 shadow-lg",
            "animate-in fade-in-0 zoom-in-95 duration-100",
            align === "end" ? "right-0" : "left-0"
          )}
        >
          {items.filter(Boolean).map((item, i) => {
            if (item === "divider") return <div key={`d${i}`} role="separator" className="my-1 h-px bg-border" />;
            const Icon = item.icon;
            const classes = cn(
              "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm outline-none",
              "focus:bg-surface-2 hover:bg-surface-2",
              item.tone === "danger" ? "text-danger" : "text-fg",
              item.disabled && "opacity-50 pointer-events-none"
            );
            const content = (
              <>
                {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
                {item.label}
              </>
            );
            const common = {
              role: "menuitem",
              tabIndex: -1,
              "aria-disabled": item.disabled || undefined,
              className: classes,
            };
            return item.to ? (
              <Link key={item.label} to={item.to} {...common} onClick={() => close(false)}>
                {content}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                {...common}
                onClick={(e) => {
                  e.stopPropagation();
                  close(false);
                  item.onClick?.();
                }}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Menu;
