"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import ePub from "epubjs";
import type { Book, NavItem, Rendition } from "epubjs";
import type {
  EpubBookSelection,
  ReaderApi,
  ReaderOutlineItem,
  ReaderSearchHit,
} from "@/components/reader/reader-contract";
import type { EpubDisplaySettings } from "@/components/reader/epub-types";
import type { PageLayout } from "./page-layout";
import {
  chapterLengthAt,
  charOffsetFromContents,
  charOffsetWithinChapter,
  findScrollableElement,
  readEpubScrollMetrics,
} from "@/components/reader/epub-char-offset";
import {
  hostHasEpubContent,
  restoreEpubPosition,
  waitForElementSize,
} from "@/components/reader/epub-open";
import {
  asEpubLocation,
  getManagerContainer,
  getRenditionContents,
} from "@/components/reader/epub-rendition";
import type { EpubContents, EpubLocation } from "@/components/reader/epub-rendition";
import {
  shouldIgnoreReaderKey,
  pageTurnFor,
  scrollTargetFor,
} from "@/components/reader/reader-keys";
import {
  THEME_STYLES,
  paintThemeIntoContents,
  safeDestroyEpubBook,
  themeCss,
  FONT_STACKS,
  MARGIN_METRICS,
  readerFontCss,
} from "@/components/reader/epub-theme";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL } from "@/lib/highlight-colors";
import type { EpubPosition } from "@/lib/progress";
import "./epub-host.css";

type EpubHighlight = Pick<Highlight, "id" | "color"> & {
  position: { cfi: string; spineIndex?: number };
};

export type EpubSelection = EpubBookSelection;

type Props = {
  data: ArrayBuffer;
  initial: EpubPosition | null;
  display: EpubDisplaySettings;
  /** Effective pages-per-view after width clamping (saved preference lives on `display`). */
  pageLayout?: PageLayout;
  onReaderInteraction?: () => void;
  onReaderKey?: (event: KeyboardEvent) => void;
  /** Server spine character counts (D084) — needed for in-chapter save/compare. */
  spineCharCounts?: Array<number>;
  highlights: Array<EpubHighlight>;
  onPosition: (position: EpubPosition) => void;
  /** Human chapter name for the current spine item (falls back to “Chapter N”). */
  onChapterLabel?: (label: string | null) => void;
  /** Flattened chapter navigation for the Contents panel. */
  onOutline?: (outline: Array<ReaderOutlineItem>, spineLabels: Record<number, string>) => void;
  onSelectionChange?: (selection: EpubSelection | null) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  jumpTo?: { position: EpubPosition; token: number } | null;
  apiRef?: RefObject<ReaderApi | null>;
};

const SEARCH_HIT_LIMIT = 60;

function applyReaderChrome(rendition: Rendition, settings: EpubDisplaySettings) {
  const { theme, fontFace, fontPct } = settings;
  for (const name of ["light", "dark", "sepia"] as const) {
    rendition.themes.registerCss(name, themeCss({ ...settings, theme: name }));
  }
  rendition.themes.select(theme);
  const themesApi = rendition.themes as Rendition["themes"] & {
    removeOverride?: (name: string) => void;
  };
  // Paper and neutral ink are painted by themeCss into the chapter document.
  themesApi.removeOverride?.("color");
  themesApi.removeOverride?.("background");
  themesApi.removeOverride?.("background-color");
  const stack = FONT_STACKS[fontFace];
  if (stack) {
    rendition.themes.override("font-family", stack, true);
    rendition.themes.font(stack);
  } else {
    themesApi.removeOverride?.("font-family");
  }
  rendition.themes.fontSize(`${(18 * fontPct) / 100}px`);

  for (const c of getRenditionContents(rendition)) {
    paintThemeIntoContents(c, settings);
  }
}

function normalizeSpace(text: string): string {
  return text.replaceAll(/\s+/g, " ").trim();
}

function excerptAround(raw: string, query: string): string {
  const text = normalizeSpace(raw.replaceAll(/\.{3}/g, " "));
  const lower = text.toLowerCase();
  const at = lower.indexOf(query.toLowerCase());
  if (at < 0) {
    return text.slice(0, 180);
  }
  const start = Math.max(0, at - 50);
  const end = Math.min(text.length, at + query.length + 110);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

function buildTocLabels(book: Book, toc: Array<NavItem>): Array<{ index: number; label: string }> {
  const entries: Array<{ index: number; label: string }> = [];
  const walk = (items: Array<NavItem>) => {
    for (const item of items) {
      const href = item.href?.split("#")[0];
      if (href) {
        const section = book.spine.get(href);
        const index = section?.index;
        if (typeof index === "number") {
          const label = normalizeSpace(item.label || "");
          if (label && !entries.some((e) => e.index === index)) {
            entries.push({ index, label });
          }
        }
      }
      if (item.subitems?.length) {
        walk(item.subitems);
      }
    }
  };
  walk(toc);
  return entries.sort((a, b) => a.index - b.index);
}

/** Flatten the EPUB nav tree into rows the Contents panel can render with indentation. */
function buildOutline(toc: Array<NavItem>, depth = 0): Array<ReaderOutlineItem> {
  const rows: Array<ReaderOutlineItem> = [];
  for (const [i, item] of toc.entries()) {
    const label = normalizeSpace(item.label || "");
    if (label) {
      rows.push({
        id: `${depth}-${i}-${item.id || item.href || label}`,
        label,
        depth,
        href: item.href,
      });
    }
    if (item.subitems?.length) {
      rows.push(...buildOutline(item.subitems, depth + 1));
    }
  }
  return rows;
}

/** Flat map of spine index → chapter title, used by annotation and bookmark rows. */
function buildSpineLabels(book: Book, toc: Array<NavItem>): Record<number, string> {
  const map: Record<number, string> = {};
  for (const entry of buildTocLabels(book, toc)) {
    map[entry.index] = entry.label;
  }
  return map;
}

function labelAt(entries: Array<{ index: number; label: string }>, index: number): string {
  let found: string | null = null;
  for (const entry of entries) {
    if (entry.index <= index) {
      found = entry.label;
    } else {
      break;
    }
  }
  return found ?? `Chapter ${index + 1}`;
}

function selectionInContents(
  contents: EpubContents,
  host: HTMLElement,
): { text: string; cfiRange: string; anchor: EpubSelection["anchor"] } | null {
  const win = contents.window;
  if (!win) {
    return null;
  }
  const sel = win.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
    return null;
  }
  const text = sel.toString().replaceAll(/\s+/g, " ").trim();
  if (text.length < 2) {
    return null;
  }
  const range = sel.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  const frame = win.frameElement as HTMLElement | null;
  const frameRect = frame?.getBoundingClientRect() ?? host.getBoundingClientRect();
  // epub.js may scale the iframe; translate both axes so the toolbar lands on the ink.
  const scaleX = frame && frame.offsetWidth > 0 ? frameRect.width / frame.offsetWidth : 1;
  const scaleY = frame && frame.offsetHeight > 0 ? frameRect.height / frame.offsetHeight : 1;
  const cfiRange = typeof contents.cfiFromRange === "function" ? contents.cfiFromRange(range) : "";
  // Viewport coordinates: the toolbar is fixed, so it stays put while the book scrolls.
  return {
    text: text.slice(0, 2000),
    cfiRange,
    anchor: {
      top: frameRect.top + rect.top * scaleY,
      left: frameRect.left + rect.left * scaleX,
      width: rect.width * scaleX,
      height: rect.height * scaleY,
    },
  };
}

export function EpubReader({
  data,
  initial,
  display,
  pageLayout = "single",
  onReaderInteraction,
  onReaderKey,
  spineCharCounts = [],
  highlights,
  onPosition,
  onChapterLabel,
  onOutline,
  onSelectionChange,
  onReady,
  onError,
  jumpTo,
  apiRef,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const paintedRef = useRef<Map<string, string>>(new Map());
  const lastCfiRef = useRef<string | null>(initial?.cfi ?? null);
  const liveRef = useRef<EpubPosition | null>(initial);
  const spineCountsRef = useRef(spineCharCounts);
  const displayRef = useRef(display);
  const tocLabelsRef = useRef<Array<{ index: number; label: string }>>([]);
  const spineLabelsRef = useRef<Record<number, string>>({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onPositionRef = useRef(onPosition);
  const onChapterLabelRef = useRef(onChapterLabel);
  const onOutlineRef = useRef(onOutline);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const interactionRef = useRef(onReaderInteraction);
  const readerKeyRef = useRef(onReaderKey);

  useEffect(() => {
    interactionRef.current = onReaderInteraction;
    readerKeyRef.current = onReaderKey;
  }, [onReaderInteraction, onReaderKey]);

  useEffect(() => {
    onPositionRef.current = onPosition;
    onChapterLabelRef.current = onChapterLabel;
    onOutlineRef.current = onOutline;
    onSelectionChangeRef.current = onSelectionChange;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onPosition, onChapterLabel, onOutline, onSelectionChange, onReady, onError]);

  useEffect(() => {
    spineCountsRef.current = spineCharCounts;
  }, [spineCharCounts]);

  useEffect(() => {
    displayRef.current = display;
  }, [display]);

  // Blocks resize while the first display is in flight (epub.js #1384 → blank host)
  const openingRef = useRef(false);
  const layout = display.layout;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    let cancelled = false;
    openingRef.current = true;
    setReady(false);
    setError(null);
    paintedRef.current = new Map();
    host.replaceChildren();

    const resumePosition = liveRef.current ?? initial;
    const resumeCfi = resumePosition?.cfi ?? lastCfiRef.current;

    // openAs binary: ArrayBuffer must stay in-archive (never HTTP for container.xml)
    const book = ePub(data.slice(0), { openAs: "binary" });
    bookRef.current = book;
    const fonts = readerFontCss(document);

    void (async () => {
      try {
        await book.ready;
        if (cancelled) {
          return;
        }

        const size = await waitForElementSize(host, { cancelled: () => cancelled });
        if (cancelled) {
          return;
        }

        const rendition = book.renderTo(host, {
          width: size.width,
          height: size.height,
          // scrolled-doc is far more reliable than continuous (avoids empty container races)
          manager: "default",
          flow: layout === "scroll" ? "scrolled-doc" : "paginated",
          spread:
            layout === "pages" && pageLayout === "double" ? "always" : "none",
          allowScriptedContent: false,
        });
        if (cancelled) {
          try {
            rendition.destroy();
          } catch {
            // ignore
          }
          return;
        }
        renditionRef.current = rendition;

        const reportPosition = (location: EpubLocation) => {
          // Opening/restore relocated events must not auto-save — they often fire at
          // chapter top and would clobber a mid-chapter continue-here (D050).
          if (openingRef.current) {
            return;
          }
          lastCfiRef.current = location.start.cfi;

          const spineIndex = location.start.index;
          const chapterLen = chapterLengthAt(spineCountsRef.current, spineIndex);
          const first = getRenditionContents(rendition)[0];
          const fromCfi = charOffsetFromContents({
            contents: first,
            cfi: location.start.cfi,
            chapterLen,
          });
          const doc = first?.document ?? first?.window?.document ?? null;
          const mgr = getManagerContainer(rendition);
          const scroll = readEpubScrollMetrics(
            host,
            first?.window,
            mgr,
            findScrollableElement(doc),
          );
          const charOffset = charOffsetWithinChapter({
            chapterLen,
            location: location.start,
            scroll,
            atEnd: location.atEnd,
            fromCfi,
          });
          const position: EpubPosition = {
            spineIndex,
            charOffset,
            cfi: location.start.cfi,
          };
          liveRef.current = position;
          onPositionRef.current(position);
          onChapterLabelRef.current?.(labelAt(tocLabelsRef.current, spineIndex));
        };

        const pushFromCurrentLocation = () => {
          const loc = asEpubLocation(rendition.currentLocation());
          if (loc) {
            reportPosition(loc);
          }
        };

        let scrollTick = false;
        const onStageScroll = () => {
          if (openingRef.current) {
            return;
          }
          if (scrollTick) {
            return;
          }
          scrollTick = true;
          requestAnimationFrame(() => {
            scrollTick = false;
            pushFromCurrentLocation();
          });
        };

        const bindStageScroll = () => {
          const container =
            getManagerContainer(rendition) ?? host.querySelector<HTMLElement>(".epub-container");
          if (!container || container.dataset.rsScrollBound === "1") {
            return;
          }
          container.dataset.rsScrollBound = "1";
          container.addEventListener("scroll", onStageScroll, { passive: true });
        };

        rendition.on("relocated", reportPosition);

        rendition.hooks.content.register((contents: EpubContents) => {
          if (contents.document && fonts) {
            const style = contents.document.createElement("style");
            style.textContent = fonts;
            contents.document.head.append(style);
          }
          paintThemeIntoContents(contents, displayRef.current);
          bindStageScroll();
          const win = contents.window;
          const doc = contents.document ?? win?.document ?? null;
          if (win) {
            win.addEventListener("scroll", onStageScroll, { passive: true });
          }
          if (win && doc && doc.documentElement.dataset.rsKeyBound !== "1") {
            doc.documentElement.dataset.rsKeyBound = "1";
            win.addEventListener("keydown", (event) => {
              readerKeyRef.current?.(event);
              handleChapterKey(event, doc);
            });
            // The chapter lives in a separate document. Events don't bubble to the shell.
            const reveal = () => interactionRef.current?.();
            win.addEventListener("pointermove", reveal, { passive: true });
            win.addEventListener("pointerdown", reveal, { passive: true });
            win.addEventListener("wheel", reveal, { passive: true });
          }
          if (win && doc && doc.documentElement.dataset.rsSelBound !== "1") {
            doc.documentElement.dataset.rsSelBound = "1";
            let selTimer: ReturnType<typeof setTimeout> | null = null;
            // Touch and keyboard selections never emit epub.js's mouseup "selected".
            // Replaced chapters get a fresh document, so one listener per doc is enough.
            doc.addEventListener(
              "selectionchange",
              () => {
                if (selTimer) {
                  clearTimeout(selTimer);
                }
                selTimer = setTimeout(() => {
                  selTimer = null;
                  const picked = selectionInContents(contents, host);
                  if (!picked) {
                    onSelectionChangeRef.current?.(null);
                    return;
                  }
                  const loc = rendition.currentLocation() as { start?: { index?: number } } | null;
                  onSelectionChangeRef.current?.({
                    text: picked.text,
                    cfiRange: picked.cfiRange,
                    spineIndex: loc?.start?.index ?? 0,
                    anchor: picked.anchor,
                  });
                }, 140);
              },
              { passive: true },
            );
          }
          // A plain click inside the book dismisses the selection toolbar.
          doc?.addEventListener(
            "pointerdown",
            () => {
              onSelectionChangeRef.current?.(null);
            },
            { passive: true },
          );
          const inner = findScrollableElement(doc);
          if (inner && inner.dataset.rsScrollBound !== "1") {
            inner.dataset.rsScrollBound = "1";
            inner.addEventListener("scroll", onStageScroll, { passive: true });
          }
        });

        applyReaderChrome(rendition, displayRef.current);

        rendition.on("selected", (cfiRange: string, contents: { window?: Window }) => {
          const picked = selectionInContents(
            {
              window: contents.window,
              cfiFromRange: () => cfiRange,
            },
            host,
          );
          if (!picked) {
            return;
          }
          const loc = rendition.currentLocation() as { start?: { index?: number } } | null;
          onSelectionChangeRef.current?.({
            text: picked.text,
            cfiRange: picked.cfiRange || cfiRange,
            spineIndex: loc?.start?.index ?? 0,
            anchor: picked.anchor,
          });
        });

        const nav = await book.loaded.navigation;
        if (cancelled) {
          return;
        }
        const toc = nav.toc ?? [];
        tocLabelsRef.current = buildTocLabels(book, toc);
        spineLabelsRef.current = buildSpineLabels(book, toc);
        onOutlineRef.current?.(buildOutline(toc), spineLabelsRef.current);

        await restoreEpubPosition({
          rendition,
          book,
          host,
          initial: resumePosition,
          resumeCfi,
          spineCharCounts: spineCountsRef.current,
          cancelled: () => cancelled,
        });

        if (cancelled) {
          return;
        }

        bindStageScroll();

        if (!cancelled) {
          openingRef.current = false;
          setReady(true);
          onReadyRef.current?.();
          // First save-eligible report only after restore finished
          pushFromCurrentLocation();
          const loc = asEpubLocation(rendition.currentLocation());
          if (loc) {
            onChapterLabelRef.current?.(labelAt(tocLabelsRef.current, loc.start.index));
          }
        }
      } catch {
        openingRef.current = false;
        if (!cancelled) {
          setError("Couldn't open this EPUB.");
          onErrorRef.current?.("Couldn't open this EPUB.");
        }
      }
    })();

    return () => {
      cancelled = true;
      openingRef.current = false;
      const live = renditionRef.current;
      if (live) {
        try {
          live.destroy();
        } catch {
          // ignore
        }
      }
      safeDestroyEpubBook(book);
      bookRef.current = null;
      renditionRef.current = null;
      paintedRef.current = new Map();
      host.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // pageLayout updates go through rendition.spread() below — remounting would lose place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, layout]);

  // Update facing pages without reopening the book when only the spread preference changes.
  useEffect(() => {
    const rendition = renditionRef.current;
    const host = hostRef.current;
    if (!rendition || !host || !ready || layout !== "pages") {
      return;
    }
    rendition.spread(pageLayout === "double" ? "always" : "none");
    const rect = host.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      rendition.resize(rect.width, rect.height);
    }
  }, [pageLayout, layout, ready]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !onReaderInteraction) {
      return;
    }
    const notify = () => onReaderInteraction();
    host.addEventListener("pointerdown", notify);
    host.addEventListener("wheel", notify, { passive: true });
    return () => {
      host.removeEventListener("pointerdown", notify);
      host.removeEventListener("wheel", notify);
    };
  }, [onReaderInteraction, ready]);

  const previousDisplayRef = useRef(display);
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!ready || !rendition || openingRef.current) {
      return;
    }
    const previous = previousDisplayRef.current;
    previousDisplayRef.current = display;
    const reflow =
      previous.fontPct !== display.fontPct ||
      previous.lineHeightPct !== display.lineHeightPct ||
      previous.margin !== display.margin ||
      previous.fontFace !== display.fontFace ||
      previous.align !== display.align ||
      previous.letterSpacing !== display.letterSpacing;
    const position = liveRef.current;
    if (reflow) {
      openingRef.current = true;
    }
    applyReaderChrome(rendition, display);
    if (!reflow || !position?.cfi) {
      openingRef.current = false;
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void rendition
        .display(position.cfi)
        .catch(() => {
          // Keep the mounted passage if a publisher CFI cannot be restored.
        })
        .finally(() => {
          if (!cancelled && renditionRef.current === rendition) {
            liveRef.current = position;
            lastCfiRef.current = position.cfi ?? null;
            openingRef.current = false;
          }
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (renditionRef.current === rendition) {
        openingRef.current = false;
      }
    };
  }, [display, ready]);

  useEffect(() => {
    const host = hostRef.current;
    if (!ready || !host) {
      return;
    }

    const recoverIfBlank = (rendition: Rendition) => {
      if (hostHasEpubContent(host)) {
        return;
      }
      const cfi = lastCfiRef.current;
      void rendition.display(cfi || undefined).catch(() => {
        void rendition.display();
      });
    };

    let lastWidth = host.clientWidth;
    let lastHeight = host.clientHeight;
    const resize = () => {
      if (openingRef.current) {
        return;
      }
      const rendition = renditionRef.current;
      if (!rendition || typeof rendition.resize !== "function") {
        return;
      }
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w < 80 || h < 120 || (w === lastWidth && h === lastHeight)) {
        return;
      }
      lastWidth = w;
      lastHeight = h;
      const position = liveRef.current;
      openingRef.current = true;
      try {
        rendition.resize(w, h);
        void rendition
          .display(position?.cfi ?? undefined)
          .catch(() => recoverIfBlank(rendition))
          .finally(() => {
            if (renditionRef.current !== rendition) {
              return;
            }
            liveRef.current = position;
            lastCfiRef.current = position?.cfi ?? null;
            openingRef.current = false;
          });
      } catch {
        openingRef.current = false;
      }
    };

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleResize = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(resize, 80);
    };

    // Delay first resize until after the paint that set ready — never during open
    const boot = setTimeout(resize, 100);
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(host);
    window.addEventListener("resize", scheduleResize);
    return () => {
      clearTimeout(boot);
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      ro.disconnect();
      window.removeEventListener("resize", scheduleResize);
    };
  }, [ready, layout]);

  // External jumps (bookmarks, notes, search, other device) each carry a fresh token.
  const appliedJumpRef = useRef<number | null>(null);
  useEffect(() => {
    if (!jumpTo || !ready) {
      return;
    }
    if (appliedJumpRef.current === jumpTo.token) {
      return;
    }
    appliedJumpRef.current = jumpTo.token;
    const rendition = renditionRef.current;
    const book = bookRef.current;
    if (!rendition || !book) {
      return;
    }
    void (async () => {
      try {
        if (jumpTo.position.cfi) {
          await rendition.display(jumpTo.position.cfi);
        } else {
          // No cfi (e.g. a paper log converted from %): open the chapter, then scroll to charOffset.
          const host = hostRef.current;
          if (host) {
            await restoreEpubPosition({
              rendition,
              book,
              host,
              initial: jumpTo.position,
              resumeCfi: null,
              spineCharCounts: spineCountsRef.current,
              cancelled: () => renditionRef.current !== rendition,
            });
          } else {
            const item = book.spine.get(jumpTo.position.spineIndex);
            await rendition.display(item?.href ?? undefined);
          }
        }
      } catch {
        // ignore
      }
    })();
  }, [jumpTo, ready]);

  useEffect(() => {
    const rendition = renditionRef.current;
    if (!ready || !rendition) {
      return;
    }

    const nextIds = new Set(highlights.map((h) => h.id));
    for (const [id, cfi] of paintedRef.current) {
      if (!nextIds.has(id)) {
        try {
          rendition.annotations.remove(cfi.split("|")[0], "highlight");
        } catch {
          // already gone
        }
        paintedRef.current.delete(id);
      }
    }

    for (const h of highlights) {
      const cfi = h.position.cfi;
      if (!cfi) {
        continue;
      }
      if (paintedRef.current.get(h.id) === `${cfi}|${h.color}`) {
        continue;
      }
      const previous = paintedRef.current.get(h.id);
      if (previous) {
        try {
          rendition.annotations.remove(previous.split("|")[0], "highlight");
        } catch {
          // ignore
        }
      }
      try {
        rendition.annotations.highlight(cfi, { id: h.id }, undefined, `hl-${h.color}`, {
          fill: HIGHLIGHT_FILL[h.color as HighlightColor] ?? HIGHLIGHT_FILL.yellow,
          "fill-opacity": "1",
          "mix-blend-mode": "normal",
        });
        paintedRef.current.set(h.id, `${cfi}|${h.color}`);
      } catch {
        // Bad/stale CFI
      }
    }
  }, [highlights, ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shouldIgnoreReaderKey(e)) {
        return;
      }
      // Focus is on the chrome (not inside the book iframe) — still turn/scroll.
      handleChromeKey(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // handleChromeKey reads live state through refs, so it never needs rebinding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Arrow/Page/Home/End keys scroll the chapter's real scroller in scroll mode. */
  function scrollReader(e: KeyboardEvent, doc: Document | null): boolean {
    const rendition = renditionRef.current;
    const owner: HTMLElement | null =
      findScrollableElement(doc) ??
      (rendition ? getManagerContainer(rendition) : null) ??
      (doc?.scrollingElement as HTMLElement | null | undefined) ??
      null;
    if (!owner) {
      return false;
    }

    const next = scrollTargetFor(e.key, owner);
    if (next === null) {
      return false;
    }
    e.preventDefault();
    owner.scrollTo({ top: next, behavior: "smooth" });
    return true;
  }

  function handleChromeKey(e: KeyboardEvent) {
    if (!renditionRef.current || openingRef.current) {
      return;
    }
    const direction = pageTurnFor(e.key);
    if (displayRef.current.layout === "pages") {
      if (direction === 0) {
        return;
      }
      e.preventDefault();
      if (direction > 0) {
        void renditionRef.current?.next();
      } else {
        void renditionRef.current?.prev();
      }
      return;
    }
    scrollReader(e, getRenditionContents(renditionRef.current)[0]?.document ?? null);
  }

  /**
   * Keys pressed inside the book iframe never reach our window listener, so each
   * chapter document gets its own handler (pages → turn, scroll → scroll).
   */
  function handleChapterKey(e: KeyboardEvent, doc: Document | null) {
    if (shouldIgnoreReaderKey(e) || openingRef.current) {
      return;
    }
    const direction = pageTurnFor(e.key);
    if (displayRef.current.layout === "pages") {
      if (direction === 0) {
        return;
      }
      e.preventDefault();
      if (direction > 0) {
        void renditionRef.current?.next();
      } else {
        void renditionRef.current?.prev();
      }
      return;
    }
    scrollReader(e, doc);
  }

  // Search walks the book's spine; chapters stay cached so the visible view is never torn down.
  useEffect(() => {
    if (!apiRef) {
      return;
    }
    const api: ReaderApi = {
      search: async (rawQuery, signal) => {
        const book = bookRef.current;
        const query = normalizeSpace(rawQuery).toLowerCase();
        if (!book || query.length < 2) {
          return { hits: [] };
        }
        const items: Array<EpubSpineSection> = [];
        book.spine.each((section: EpubSpineSection) => items.push(section));
        const hits: Array<ReaderSearchHit> = [];
        let capped = false;
        for (let i = 0; i < items.length; i++) {
          if (signal.aborted) {
            break;
          }
          if (hits.length >= SEARCH_HIT_LIMIT) {
            capped = true;
            break;
          }
          const section = items[i];
          if (!section) {
            continue;
          }
          try {
            await section.load(book.load.bind(book));
          } catch {
            continue;
          }
          if (signal.aborted) {
            break;
          }
          let matches: Array<{ cfi: string; excerpt: string }>;
          try {
            matches = section.search?.(query) ?? section.find?.(query) ?? [];
          } catch {
            try {
              matches = section.find?.(query) ?? [];
            } catch {
              matches = [];
            }
          }
          const label = labelAt(tocLabelsRef.current, section.index);
          for (const match of matches) {
            hits.push({
              id: `${section.index}:${match.cfi}`,
              label,
              excerpt: excerptAround(match.excerpt, query),
              cfi: match.cfi,
            });
            if (hits.length >= SEARCH_HIT_LIMIT) {
              capped = true;
              break;
            }
          }
          // Yield so typing in the search field stays responsive.
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 0);
          });
        }
        return {
          hits,
          note: capped ? `Showing the first ${SEARCH_HIT_LIMIT} matches.` : undefined,
        };
      },
      jumpToHit: (hit) => {
        const rendition = renditionRef.current;
        if (!rendition || !hit.cfi) {
          return;
        }
        lastCfiRef.current = hit.cfi;
        void rendition.display(hit.cfi).catch(() => {
          // stale result
        });
      },
      goToOutline: (item) => {
        const rendition = renditionRef.current;
        if (!rendition || !item.href) {
          return;
        }
        void rendition.display(item.href).catch(() => {
          // stale nav target
        });
      },
      next: () => {
        void renditionRef.current?.next();
      },
      prev: () => {
        void renditionRef.current?.prev();
      },
      clearSelection: () => {
        for (const c of getRenditionContents(renditionRef.current)) {
          c.window?.getSelection()?.removeAllRanges();
        }
        onSelectionChangeRef.current?.(null);
      },
    };
    apiRef.current = api;
    return () => {
      if (apiRef.current === api) {
        apiRef.current = null;
      }
    };
  }, [apiRef]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={`epub-host min-h-0 flex-1 ${THEME_STYLES[display.theme].host}`}
      style={
        display.layout === "pages"
          ? {
              maxWidth: MARGIN_METRICS[display.margin].pageWidth * (pageLayout === "double" ? 2 : 1),
              marginInline: "auto",
            }
          : undefined
      }
      aria-busy={!ready}
    />
  );
}

type EpubSpineSection = {
  index: number;
  load: (request?: unknown) => Promise<unknown>;
  search?: (query: string) => Array<{ cfi: string; excerpt: string }>;
  find?: (query: string) => Array<{ cfi: string; excerpt: string }>;
};
