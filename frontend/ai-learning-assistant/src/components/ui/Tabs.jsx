import React, { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "../../lib/cn";

/**
 * Accessible tabs (WAI-ARIA tablist with arrow-key navigation).
 * - `tabs`: [{ id, label, icon?, badge?, content }]
 * - `urlParam`: keep the active tab in the URL (?tab=...) so it survives reloads and back/forward
 * - Panels mount the first time they are opened and then stay mounted (no refetch on switch).
 */
const Tabs = ({ tabs, value, onChange, urlParam, defaultValue, className, listClassName }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [internal, setInternal] = useState(defaultValue || tabs[0]?.id);
  const baseId = useId();
  const listRef = useRef(null);

  const fromUrl = urlParam ? searchParams.get(urlParam) : null;
  const active =
    value ?? (fromUrl && tabs.some((t) => t.id === fromUrl) ? fromUrl : null) ?? internal ?? tabs[0]?.id;

  const [mounted, setMounted] = useState(() => new Set([active]));
  if (!mounted.has(active)) setMounted(new Set([...mounted, active]));

  // On narrow screens the tab bar scrolls sideways: keep the active tab in view (e.g. when a
  // link opens ?tab=quizzes), without moving the page itself
  useEffect(() => {
    const scroller = listRef.current?.parentElement;
    const tab = listRef.current?.querySelector('[aria-selected="true"]');
    if (!scroller || !tab || scroller.scrollWidth <= scroller.clientWidth) return;
    const left = tab.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft;
    const right = left + tab.offsetWidth;
    if (left < scroller.scrollLeft) scroller.scrollLeft = left - 16;
    else if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth + 16;
  }, [active]);

  const select = (id) => {
    if (urlParam) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(urlParam, id);
          return next;
        },
        { replace: true }
      );
    }
    setInternal(id);
    onChange?.(id);
  };

  const onKeyDown = (e) => {
    const index = tabs.findIndex((t) => t.id === active);
    let next = null;
    if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    select(tabs[next].id);
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };

  return (
    <div className={className}>
      <div className="overflow-x-auto custom-scrollbar -mx-1 px-1">
        <div
          ref={listRef}
          role="tablist"
          onKeyDown={onKeyDown}
          className={cn("flex min-w-max gap-1 border-b border-border", listClassName)}
        >
          {tabs.map((tab) => {
            const selected = tab.id === active;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(tab.id)}
                className={cn(
                  "relative -mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  selected
                    ? "border-primary text-fg"
                    : "border-transparent text-muted hover:text-fg hover:border-border-strong"
                )}
              >
                {Icon && <Icon className="size-4" aria-hidden="true" />}
                {tab.label}
                {tab.badge != null && (
                  <span className="rounded-full bg-surface-3 px-1.5 text-xs text-muted">{tab.badge}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {tabs.map((tab) =>
        mounted.has(tab.id) ? (
          <div
            key={tab.id}
            role="tabpanel"
            id={`${baseId}-panel-${tab.id}`}
            aria-labelledby={`${baseId}-tab-${tab.id}`}
            hidden={tab.id !== active}
            className="pt-5"
          >
            {tab.content}
          </div>
        ) : null
      )}
    </div>
  );
};

export default Tabs;
