import { useEffect, useLayoutEffect, useRef } from "react";

/** Listen for keydown on the window, always calling the latest `handler`. */
export const useKeydown = (handler) => {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    const onKey = (event) => latest.current?.(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
};

/**
 * True when the key press belongs to a focused control: Enter on a button or link activates it
 * natively, and typing in a field must not trigger shortcuts.
 */
export const isFromControl = (event) =>
  Boolean(event.target?.closest?.("button, a[href], input, textarea, select, [contenteditable='true']"));

/** A plain key press, without modifiers (so browser shortcuts keep working). */
export const isPlainKey = (event) => !event.metaKey && !event.ctrlKey && !event.altKey;
