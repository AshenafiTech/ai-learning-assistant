import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lightbulb,
  MessageSquareText,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "../../lib/cn";
import { Button, Skeleton, Spinner } from "../ui";

// react-pdf: the worker must be configured in the module that renders <Document>/<Page>.
// Vite emits the worker as its own hashed file in /assets (it is only fetched when a PDF opens).
// "legacy" matches the polyfilled PDF.js build aliased in vite.config.js.
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();

// Fonts, character maps and image decoders PDF.js loads on demand (copied by vite.config.js)
const DATA_URL = new URL(`${import.meta.env.BASE_URL}pdfjs/`, window.location.href).href;
const PDF_OPTIONS = {
  cMapUrl: `${DATA_URL}cmaps/`,
  standardFontDataUrl: `${DATA_URL}standard_fonts/`,
  wasmUrl: `${DATA_URL}wasm/`,
  iccUrl: `${DATA_URL}iccs/`,
};

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]; // multiples of the fit-to-width size
const PAD_Y = 12; // space above the first and below the last page
const PAGE_GAP = 12;
const MAX_CANVAS_PIXELS = 2 ** 23; // ~8 megapixels per page keeps memory in check on phones
const MAX_SELECTION_CHARS = 1500;
const REPORT_DELAY = 400; // ms of stillness before the visible page is reported

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const isCoarsePointer = () => window.matchMedia?.("(pointer: coarse)").matches;

/** Index of the first page whose bottom edge is at or below `y`. */
const firstPageEndingAfter = (tops, heights, y) => {
  let lo = 0;
  let hi = tops.length - 1;
  let found = tops.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tops[mid] + heights[mid] >= y) {
      found = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return found;
};

/** One page: a white placeholder of the right size; the real page is drawn only near the viewport. */
const PageSlot = memo(function PageSlot({ number, top, left, width, height, rendered, highlighted, onLoad, errorText }) {
  // Cap the canvas resolution: sharp on high-DPI screens without huge canvases when zoomed in
  const pixelRatio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
  return (
    <div
      data-page-number={number}
      className={cn(
        // Paper stays white in dark mode, like the PDF itself
        "absolute overflow-hidden bg-white shadow-sm outline-2 outline-offset-4 transition-[outline-color] duration-500",
        highlighted ? "outline-primary" : "outline-transparent"
      )}
      style={{ top, left, width, height }}
    >
      {rendered && (
        <Page
          pageNumber={number}
          width={width}
          devicePixelRatio={pixelRatio}
          onLoadSuccess={onLoad}
          loading={
            <div className="flex items-center justify-center" style={{ height }}>
              <Spinner size="sm" label="" />
            </div>
          }
          error={
            <div className="flex items-center justify-center p-4 text-center text-sm text-subtle" style={{ height }}>
              {errorText}
            </div>
          }
        />
      )}
    </div>
  );
});

const LoadingPages = ({ label }) => (
  <div role="status" className="flex flex-col items-center gap-3 px-2 py-3 sm:px-4">
    <span className="self-start text-xs text-subtle">{label}</span>
    <Skeleton className="aspect-[1/1.3] w-full max-w-3xl" />
    <Skeleton className="aspect-[1/1.3] w-full max-w-3xl" />
  </div>
);

/** Floating "Ask Gobez / Explain" bar next to the selected text. */
const SelectionToolbar = ({ anchor, onAction, onClose, interactingRef }) => {
  const { t } = useTranslation("document");
  const ref = useRef(null);

  // Place it below the selection on touch screens (the phone's own copy menu sits above),
  // above it with a mouse, flipping when there is no room; keep it inside the window.
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const { offsetWidth: w, offsetHeight: h } = node;
    const gap = 10;
    const minTop = Math.max(anchor.viewTop, 8);
    const maxBottom = Math.min(anchor.viewBottom, window.innerHeight - 8);
    const below = anchor.bottom + gap;
    const above = anchor.top - h - gap;
    let y = anchor.preferBelow ? below : above;
    if (anchor.preferBelow && y + h > maxBottom && above >= minTop) y = above;
    if (!anchor.preferBelow && y < minTop) y = below;
    node.style.top = `${clamp(y, 8, window.innerHeight - h - 8)}px`;
    node.style.left = `${clamp(anchor.x - w / 2, 8, window.innerWidth - w - 8)}px`;
  }, [anchor]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose({ restoreFocus: true });
      return;
    }
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = [...ref.current.querySelectorAll("button")];
    const index = buttons.indexOf(document.activeElement);
    const next = (index + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    e.preventDefault();
    buttons[next]?.focus();
  };

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t("selection.toolbar")}
      data-pdf-selection=""
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        interactingRef.current = true;
        // Keep the text selected when clicking with a mouse
        if (e.pointerType === "mouse") e.preventDefault();
      }}
      className="fixed z-40 flex gap-1 rounded-xl border border-border bg-surface p-1 shadow-lg"
      style={{ top: -9999, left: -9999 }}
    >
      <Button variant="soft" leftIcon={MessageSquareText} aria-label={t("selection.askLabel")} onClick={() => onAction("ask")}>
        {t("selection.ask")}
      </Button>
      <Button variant="ghost" leftIcon={Lightbulb} aria-label={t("selection.explainLabel")} onClick={() => onAction("explain")}>
        {t("selection.explain")}
      </Button>
    </div>
  );
};

/**
 * In-page PDF viewer (react-pdf / PDF.js): fit-to-width pages drawn only near the viewport,
 * page jumping, zoom, selectable text with "Ask Gobez / Explain" actions.
 *
 * - `page`: 1-based page to show; when it changes the viewer scrolls there and highlights it.
 * - `onPageChange(n)`: the most visible page, reported once scrolling settles.
 * - `onSelectionAction(action, text)`: `action` is "ask" or "explain".
 * - `className`: size and frame (border, radius); the pages scroll inside the viewer.
 */
const PdfViewerInner = ({ url, title, page, onPageChange, onSelectionAction, className }) => {
  const { t } = useTranslation("document");
  const { t: tc } = useTranslation("common");

  const rootRef = useRef(null);
  const scrollRef = useRef(null);
  const callbacksRef = useRef({ onPageChange, onSelectionAction });
  const geometryRef = useRef({ tops: [], heights: [], contentWidth: 0 });
  const anchorRef = useRef(null); // where the reader is, to keep their place on zoom/resize
  const jumpRef = useRef(null); // programmatic scroll in progress: { page, until }
  const pendingRef = useRef(null); // page requested while the viewer was hidden
  const reportedRef = useRef(null); // last page sent to / received from the parent
  const currentRef = useRef(1);
  const hiddenRef = useRef(false);
  const widthRef = useRef(0);
  const initializedRef = useRef(false);
  const revealedAtRef = useRef(0);
  const highlightTimer = useRef(null);
  const interactingRef = useRef(false);

  const [doc, setDoc] = useState(null); // { numPages, ratio } (ratio = height / width of page 1)
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [ratios, setRatios] = useState({}); // pages whose shape differs from page 1
  const [range, setRange] = useState([0, -1]); // pages (indexes) to draw
  const [current, setCurrent] = useState(1);
  const [highlighted, setHighlighted] = useState(null);
  const [pageDraft, setPageDraft] = useState(null);
  const [selection, setSelection] = useState(null);

  useLayoutEffect(() => {
    callbacksRef.current = { onPageChange, onSelectionAction };
  });

  const numPages = doc?.numPages ?? 0;
  const padX = width && width < 640 ? 8 : 16;
  const pageWidth = width ? Math.max(120, Math.floor((width - padX * 2) * zoom)) : 0;
  const ready = Boolean(doc && pageWidth);
  const contentWidth = Math.max(width, pageWidth + padX * 2);

  const geometry = useMemo(() => {
    if (!doc || !pageWidth) return { tops: [], heights: [], total: 0 };
    const tops = new Array(doc.numPages);
    const heights = new Array(doc.numPages);
    let y = PAD_Y;
    for (let i = 0; i < doc.numPages; i += 1) {
      heights[i] = Math.round(pageWidth * (ratios[i + 1] ?? doc.ratio));
      tops[i] = y;
      y += heights[i] + PAGE_GAP;
    }
    return { tops, heights, total: y - PAGE_GAP + PAD_Y };
  }, [doc, pageWidth, ratios]);

  /** Work out which pages to draw and which one is most visible, from the scroll position. */
  const updateView = useCallback(() => {
    const el = scrollRef.current;
    const { tops, heights, contentWidth: cw } = geometryRef.current;
    if (!el || !el.clientHeight || !tops.length) return;
    const top = el.scrollTop;
    const bottom = top + el.clientHeight;
    const margin = el.clientHeight; // draw one screen ahead in both directions

    const first = firstPageEndingAfter(tops, heights, top - margin);
    let last = first;
    while (last + 1 < tops.length && tops[last + 1] <= bottom + margin) last += 1;
    setRange((prev) => (prev[0] === first && prev[1] === last ? prev : [first, last]));

    let best = -1;
    let bestPx = 0;
    const firstVisible = firstPageEndingAfter(tops, heights, top);
    for (let i = firstVisible; i < tops.length && tops[i] < bottom; i += 1) {
      const px = Math.min(bottom, tops[i] + heights[i]) - Math.max(top, tops[i]);
      if (px > bestPx + 1) {
        best = i;
        bestPx = px;
      }
    }
    if (best >= 0) setCurrent(best + 1);

    anchorRef.current = {
      index: firstVisible,
      offset: (top - tops[firstVisible]) / heights[firstVisible],
      centerX: cw ? (el.scrollLeft + el.clientWidth / 2) / cw : 0.5,
    };
  }, []);

  /** Bring the whole viewer into the window (e.g. on a phone, where the page around it scrolls too). */
  const revealViewer = useCallback((behavior) => {
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const marginTop = parseFloat(getComputedStyle(root).scrollMarginTop) || 0;
    const fits = rect.height + marginTop <= window.innerHeight + 1;
    const cutOff = rect.top < marginTop - 1 || rect.bottom > window.innerHeight + 1;
    if (fits && cutOff) root.scrollIntoView({ block: "nearest", behavior });
  }, []);

  const flash = useCallback((n) => {
    clearTimeout(highlightTimer.current);
    setHighlighted(n);
    highlightTimer.current = setTimeout(() => setHighlighted(null), 1800);
  }, []);

  /** Scroll page `n` to the top of the viewer. */
  const scrollToPage = useCallback(
    (n, { smooth = false, highlight = false, reveal = false } = {}) => {
      const el = scrollRef.current;
      const { tops } = geometryRef.current;
      if (!el || !tops.length || !el.clientHeight) {
        pendingRef.current = n; // hidden (other tab): go there when shown
        return;
      }
      const index = clamp(n, 1, tops.length) - 1;
      const near = Math.abs(index + 1 - currentRef.current) <= 6;
      const behavior = smooth && near && !prefersReducedMotion() ? "smooth" : "auto";
      jumpRef.current = { page: index + 1, until: performance.now() + (behavior === "smooth" ? 1000 : 250) };
      el.scrollTo({ top: Math.max(0, tops[index] - PAD_Y), behavior });
      if (highlight) flash(index + 1);
      if (reveal) revealViewer(behavior);
    },
    [flash, revealViewer]
  );

  /** Toolbar navigation: scroll and tell the parent right away. */
  const goTo = useCallback(
    (n, options) => {
      const total = geometryRef.current.tops.length;
      if (!total) return;
      const target = clamp(n, 1, total);
      reportedRef.current = target;
      scrollToPage(target, { smooth: true, ...options });
      callbacksRef.current.onPageChange?.(target);
    },
    [scrollToPage]
  );

  // Keep geometry in a ref for scroll handlers, and keep the reader's place when it changes
  useLayoutEffect(() => {
    const previous = geometryRef.current;
    geometryRef.current = { ...geometry, contentWidth };
    const el = scrollRef.current;
    const anchor = anchorRef.current;
    if (el && previous.tops.length && geometry.tops.length) {
      const jump = jumpRef.current;
      if (jump && performance.now() < jump.until) {
        el.scrollTo({ top: Math.max(0, geometry.tops[jump.page - 1] - PAD_Y) });
      } else if (anchor) {
        const i = Math.min(anchor.index, geometry.tops.length - 1);
        const top = geometry.tops[i] + anchor.offset * geometry.heights[i];
        if (Math.abs(top - el.scrollTop) > 1) el.scrollTop = top;
        if (contentWidth !== previous.contentWidth) el.scrollLeft = anchor.centerX * contentWidth - el.clientWidth / 2;
      }
    }
    updateView();
  }, [geometry, contentWidth, updateView]);

  // Container size: fit-to-width, and catch the viewer being shown again after a tab switch
  useEffect(() => {
    const el = scrollRef.current;
    let timer;
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (!w || !el.clientHeight) {
        hiddenRef.current = true; // keep the layout while hidden
        return;
      }
      if (hiddenRef.current) {
        hiddenRef.current = false;
        // Browsers drop the scroll position of hidden elements: restore it, then any pending jump
        const { tops, heights } = geometryRef.current;
        const anchor = anchorRef.current;
        if (anchor && tops.length) {
          const i = Math.min(anchor.index, tops.length - 1);
          el.scrollTop = tops[i] + anchor.offset * heights[i];
        }
        if (pendingRef.current) {
          const n = pendingRef.current;
          pendingRef.current = null;
          scrollToPage(n);
        }
      }
      clearTimeout(timer);
      const apply = () => {
        widthRef.current = w;
        setWidth(w);
      };
      if (!widthRef.current) apply();
      else if (Math.abs(widthRef.current - w) >= 1) timer = setTimeout(apply, 150); // let a window resize settle
      updateView();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [scrollToPage, updateView]);

  // Scrolling: recompute the view once per frame. Scrolling the pages by hand (wheel, swipe)
  // also brings the whole viewer into the window, so pages aren't read through a cut-off frame.
  useEffect(() => {
    const el = scrollRef.current;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        updateView();
      });
    };
    const onUserScroll = () => {
      const now = performance.now();
      if (now - revealedAtRef.current < 1000) return;
      revealedAtRef.current = now;
      revealViewer(prefersReducedMotion() ? "auto" : "smooth");
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onUserScroll, { passive: true });
    el.addEventListener("touchmove", onUserScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onUserScroll);
      el.removeEventListener("touchmove", onUserScroll);
      cancelAnimationFrame(frame);
    };
  }, [revealViewer, updateView]);

  // Jump when the requested page changes (chat citation, URL), but not for our own reports
  useEffect(() => {
    if (!ready) return;
    const first = !initializedRef.current;
    initializedRef.current = true;
    const target = page ? clamp(page, 1, numPages) : null;
    if (!target) {
      if (first) reportedRef.current = 1;
      return;
    }
    if (target === reportedRef.current) return;
    reportedRef.current = target;
    scrollToPage(target, { smooth: !first, highlight: !first || target > 1, reveal: !first });
  }, [page, ready, numPages, scrollToPage]);

  // Report the most visible page once scrolling settles (the parent replaces the URL, no history)
  useEffect(() => {
    currentRef.current = current;
    if (!ready) return undefined;
    let timer;
    const report = () => {
      const jump = jumpRef.current;
      if (jump && performance.now() < jump.until) {
        timer = setTimeout(report, jump.until - performance.now() + 50);
        return;
      }
      jumpRef.current = null;
      const n = currentRef.current;
      if (n && n !== reportedRef.current) {
        reportedRef.current = n;
        callbacksRef.current.onPageChange?.(n);
      }
    };
    timer = setTimeout(report, REPORT_DELAY);
    return () => clearTimeout(timer);
  }, [current, ready]);

  useEffect(() => () => clearTimeout(highlightTimer.current), []);

  // Text selection inside the pages -> floating actions. Mouse: after the button is released;
  // touch/keyboard: once the selection stops changing (dragging the handles fires many events).
  useEffect(() => {
    const el = scrollRef.current;
    let timer;
    let mouseSelecting = false;

    const check = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) {
        if (!interactingRef.current) setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const text = sel.toString().replace(/\s+/g, " ").trim().slice(0, MAX_SELECTION_CHARS);
      const view = el.getBoundingClientRect();
      const rects = [...range.getClientRects()].filter(
        (r) => r.width > 0 && r.height > 0 && r.bottom > view.top && r.top < view.bottom
      );
      if (!text || !rects.length) {
        setSelection(null);
        return;
      }
      const top = Math.max(view.top, Math.min(...rects.map((r) => r.top)));
      const bottom = Math.min(view.bottom, Math.max(...rects.map((r) => r.bottom)));
      const left = Math.max(view.left, Math.min(...rects.map((r) => r.left)));
      const right = Math.min(view.right, Math.max(...rects.map((r) => r.right)));
      setSelection({
        text,
        anchor: {
          top,
          bottom,
          x: (left + right) / 2,
          viewTop: view.top,
          viewBottom: view.bottom,
          preferBelow: isCoarsePointer(),
        },
      });
    };

    const onSelectionChange = () => {
      if (mouseSelecting) return;
      clearTimeout(timer);
      timer = setTimeout(check, 250);
    };
    const onPointerDown = (e) => {
      if (e.pointerType === "mouse" && e.button === 0 && el.contains(e.target)) mouseSelecting = true;
    };
    const onPointerUp = () => {
      if (!mouseSelecting) return;
      mouseSelecting = false;
      clearTimeout(timer);
      timer = setTimeout(check, 0);
    };

    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
      clearTimeout(timer);
    };
  }, []);

  const closeSelection = useCallback(({ restoreFocus = false } = {}) => {
    interactingRef.current = false;
    setSelection(null);
    if (restoreFocus) scrollRef.current?.focus({ preventScroll: true });
  }, []);

  // While the selection bar is open: hide it on scroll, Escape, or a press anywhere else
  const selectionOpen = Boolean(selection);
  useEffect(() => {
    if (!selectionOpen) return undefined;
    const onScroll = () => closeSelection();
    const onKeyDown = (e) => {
      if (e.key === "Escape") closeSelection();
    };
    const onPointerDown = (e) => {
      if (!e.target.closest?.("[data-pdf-selection]")) closeSelection();
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    };
  }, [selectionOpen, closeSelection]);

  const runSelectionAction = (action) => {
    const text = selection?.text;
    closeSelection();
    window.getSelection()?.removeAllRanges();
    if (text) onSelectionAction?.(action, text);
  };

  const onDocumentLoad = useCallback(async (pdf) => {
    try {
      const first = await pdf.getPage(1);
      const viewport = first.getViewport({ scale: 1 });
      setDoc({ numPages: pdf.numPages, ratio: viewport.height / viewport.width });
    } catch (error) {
      setLoadError(error);
    }
  }, []);

  const baseRatio = doc?.ratio;
  const onPageLoad = useCallback(
    (pdfPage) => {
      const ratio = pdfPage.originalHeight / pdfPage.originalWidth;
      if (!baseRatio || Math.abs(ratio - baseRatio) < 0.002) return;
      setRatios((prev) => (prev[pdfPage.pageNumber] === ratio ? prev : { ...prev, [pdfPage.pageNumber]: ratio }));
    },
    [baseRatio]
  );

  const onItemClick = useCallback(({ pageNumber }) => goTo(pageNumber, { highlight: true }), [goTo]);

  const retry = () => {
    setLoadError(null);
    setDoc(null);
    setProgress(null);
    setAttempt((n) => n + 1);
  };

  const commitPageDraft = () => {
    if (pageDraft === null) return;
    const n = Number.parseInt(pageDraft, 10);
    setPageDraft(null);
    if (Number.isFinite(n) && n !== current) goTo(n, { highlight: true });
  };

  const step = (direction) => {
    const jump = jumpRef.current;
    const from = jump && performance.now() < jump.until ? jump.page : current;
    goTo(from + direction);
  };

  const zoomTo = (direction) => {
    setZoom((z) =>
      direction > 0
        ? (ZOOM_STEPS.find((s) => s > z + 0.001) ?? z)
        : ([...ZOOM_STEPS].reverse().find((s) => s < z - 0.001) ?? z)
    );
  };

  const percent = Math.round(zoom * 100);
  const loadingLabel = progress ? t("viewer.loadingProgress", { percent: progress }) : t("viewer.loading");

  return (
    <section
      ref={rootRef}
      aria-label={t("viewer.region", { title: title || "" })}
      className={cn("flex min-h-0 flex-col overflow-hidden bg-surface", className)}
    >
      <div
        role="group"
        aria-label={t("viewer.controls")}
        className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1 border-b border-border bg-surface px-1 py-1.5 sm:gap-x-2 sm:px-2"
      >
        <div className="flex items-center sm:gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("viewer.previous")}
            disabled={!ready || current <= 1}
            onClick={() => step(-1)}
          >
            <ChevronUp className="size-4" aria-hidden="true" />
          </Button>
          <label className="flex items-center gap-1 text-sm text-muted sm:gap-1.5">
            <span className="hidden sm:inline">{t("viewer.page")}</span>
            <input
              type="text"
              inputMode="numeric"
              enterKeyHint="go"
              aria-label={t("viewer.pageInput")}
              disabled={!ready}
              value={pageDraft ?? (ready ? String(current) : "")}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, "").slice(0, 5))}
              onBlur={commitPageDraft}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitPageDraft();
                }
                if (e.key === "Escape") setPageDraft(null);
              }}
              // 16px text on phones: smaller inputs make iOS zoom the page on focus
              className="h-8 w-11 rounded-md border border-border bg-surface px-1 text-center text-base tabular-nums text-fg pointer-coarse:h-10 sm:text-sm disabled:opacity-50"
            />
            <span className="whitespace-nowrap tabular-nums">{t("viewer.pageOf", { total: numPages || "–" })}</span>
          </label>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("viewer.next")}
            disabled={!ready || current >= numPages}
            onClick={() => step(1)}
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center sm:gap-0.5">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("viewer.zoomOut")}
            disabled={!ready || zoom <= ZOOM_STEPS[0]}
            onClick={() => zoomTo(-1)}
          >
            <ZoomOut className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="min-w-12 px-1! tabular-nums"
            aria-label={t("viewer.fit", { percent })}
            title={t("viewer.fit", { percent })}
            disabled={!ready}
            onClick={() => setZoom(1)}
          >
            {percent}%
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("viewer.zoomIn")}
            disabled={!ready || zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            onClick={() => zoomTo(1)}
          >
            <ZoomIn className="size-4" aria-hidden="true" />
          </Button>
          <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
          <Button
            as="a"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            variant="ghost"
            size="sm"
            className="px-2!"
            aria-label={t("viewer.open")}
            title={t("viewer.open")}
          >
            <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">{t("viewer.openShort")}</span>
          </Button>
        </div>
      </div>

      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={t("viewer.pages")}
        className="custom-scrollbar relative min-h-0 flex-1 overflow-auto bg-surface-2 outline-none [scrollbar-gutter:stable] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {loadError ? (
          <div role="alert" className="flex min-h-full flex-col items-center justify-center px-6 py-10 text-center">
            <div className="mb-4 flex size-12 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <AlertTriangle className="size-6" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-fg">{t("viewer.errorTitle")}</h3>
            <p className="mt-1.5 max-w-sm text-sm text-muted">{t("viewer.errorMessage")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button as="a" href={url} target="_blank" rel="noopener noreferrer" rightIcon={ExternalLink}>
                {t("viewer.openShort")}
              </Button>
              <Button variant="secondary" leftIcon={RotateCcw} onClick={retry}>
                {tc("actions.retry")}
              </Button>
            </div>
          </div>
        ) : (
          <Document
            key={attempt}
            file={url}
            options={PDF_OPTIONS}
            suspense={false}
            loading={<LoadingPages label={loadingLabel} />}
            error={null}
            externalLinkTarget="_blank"
            onItemClick={onItemClick}
            onLoadSuccess={onDocumentLoad}
            onLoadError={setLoadError}
            onSourceError={setLoadError}
            onLoadProgress={({ loaded, total }) => {
              if (total) setProgress(Math.min(99, Math.round((loaded / total) * 100)));
            }}
          >
            {ready ? (
              <div className="relative" style={{ width: contentWidth, height: geometry.total }}>
                {geometry.tops.map((top, i) => (
                  <PageSlot
                    key={i}
                    number={i + 1}
                    top={top}
                    left={(contentWidth - pageWidth) / 2}
                    width={pageWidth}
                    height={geometry.heights[i]}
                    rendered={i >= range[0] && i <= range[1]}
                    highlighted={highlighted === i + 1}
                    onLoad={onPageLoad}
                    errorText={t("viewer.pageError")}
                  />
                ))}
              </div>
            ) : (
              <LoadingPages label={loadingLabel} />
            )}
          </Document>
        )}
      </div>

      {selection && (
        <SelectionToolbar
          anchor={selection.anchor}
          onAction={runSelectionAction}
          onClose={closeSelection}
          interactingRef={interactingRef}
        />
      )}
    </section>
  );
};

/** Remount on a new file so all state (pages, zoom, scroll) starts fresh. */
const PdfViewer = (props) => <PdfViewerInner key={props.url} {...props} />;

export default PdfViewer;
