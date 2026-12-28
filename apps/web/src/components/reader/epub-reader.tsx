"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Book, NavItem, Rendition } from "epubjs";
import type {
  EpubBookSelection,
  ReaderApi,
  ReaderOutlineItem,
  ReaderSearchHit,
  ReaderSelectionAnchor,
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
  destroyRendition,
  hardenRendition,
  openEpubBook,
  visibleTimeout,
} from "@/components/reader/epub-book";
import { bindChapterInput, bindSwipe, toViewport } from "@/components/reader/epub-input";
import { frameNeedsScriptFlag } from "@/components/reader/epub-safety";
import {
  shouldIgnoreReaderKey,
  pageTurnFor,
  scrollTargetFor,
} from "@/components/reader/reader-keys";
import {
  THEME_STYLES,
  paintThemeIntoContents,
  FONT_STACKS,
  MARGIN_METRICS,
  readerFontCss,
  waitForFontFace,
} from "@/components/reader/epub-theme";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL } from "@/lib/highlight-colors";
import type { EpubPosition } from "@/lib/progress";
import "./epub-host.css";
import "./reader-fonts.css";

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
  /** A saved highlight was tapped; the anchor is in viewport CSS px. */
  onHighlightActivate?: (id: string, anchor: ReaderSelectionAnchor) => void;
  /** Page progression of the opened book, reported once it is known. */
  onDirection?: (direction: "ltr" | "rtl") => void;
  jumpTo?: { position: EpubPosition; token: number } | null;
  /** The reader followed Contents, a search result or a link in the book. Not page turns. */
  onJumpStart?: () => void;
  /** The latest jump, `jumpTo` included, is over and its place has been reported. */
  onJumpEnd?: () => void;
  apiRef?: RefObject<ReaderApi | null>;
};

const SEARCH_HIT_LIMIT = 60;
const OPEN_TIMEOUT_MS = 45_000;
/** While scrolling, the place is worked out this often, then once more when scrolling stops. */
const SCROLL_REPORT_MS = 400;
const SCROLL_STOP_MS = 150;
/** Programmatic moves settle within this time; their events are not the reader moving. */
const QUIET_MS = 120;
const OPEN_ERROR = "Couldn't open this EPUB.";
const SLOW_ERROR = "This book is taking too long to open.";

function applyReaderChrome(rendition: Rendition, settings: EpubDisplaySettings) {
  const { fontFace, fontPct } = settings;
  const themesApi = rendition.themes as Rendition["themes"] & {
    removeOverride?: (name: string) => void;
  };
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

function selectionInContents(contents: EpubContents): EpubSelection | null {
  const win = contents.window;
  const sel = win?.getSelection();
  if (!win || !sel || sel.isCollapsed || sel.rangeCount === 0) {
    return null;
  }
  const text = normalizeSpace(sel.toString());
  if (text.length < 2) {
    return null;
  }
  const range = sel.getRangeAt(0);
  return {
    text: text.slice(0, 2000),
    cfiRange: contents.cfiFromRange?.(range) ?? "",
    spineIndex: contents.sectionIndex ?? 0,
    // The toolbar is fixed to the viewport, so it stays put while the book scrolls.
    anchor: toViewport(range.getBoundingClientRect(), win),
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
  onHighlightActivate,
  onDirection,
  jumpTo,
  onJumpStart,
  onJumpEnd,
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
  // Tied to the bytes that failed, so fresh ones get a fresh try.
  const [failure, setFailure] = useState<{ data: ArrayBuffer; message: string } | null>(null);
  const error = failure?.data === data ? failure.message : null;

  const onPositionRef = useRef(onPosition);
  const onChapterLabelRef = useRef(onChapterLabel);
  const onOutlineRef = useRef(onOutline);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const interactionRef = useRef(onReaderInteraction);
  const readerKeyRef = useRef(onReaderKey);
  const onHighlightActivateRef = useRef(onHighlightActivate);
  const onDirectionRef = useRef(onDirection);
  const jumpCallbacksRef = useRef({ onJumpStart, onJumpEnd });
  const highlightsRef = useRef(highlights);
  const directionRef = useRef<"ltr" | "rtl">("ltr");
  const pushPositionRef = useRef<(() => void) | null>(null);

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
    onHighlightActivateRef.current = onHighlightActivate;
    onDirectionRef.current = onDirection;
  }, [
    onPosition,
    onChapterLabel,
    onOutline,
    onSelectionChange,
    onReady,
    onError,
    onHighlightActivate,
    onDirection,
  ]);

  useEffect(() => {
    jumpCallbacksRef.current = { onJumpStart, onJumpEnd };
  }, [onJumpStart, onJumpEnd]);

  useEffect(() => {
    highlightsRef.current = highlights;
  }, [highlights]);

  useEffect(() => {
    spineCountsRef.current = spineCharCounts;
  }, [spineCharCounts]);

  useEffect(() => {
    displayRef.current = display;
  }, [display]);

  // Blocks resize while the first display is in flight (epub.js #1384 → blank host)
  const openingRef = useRef(false);
  // Same meaning after opening: the book is moving by itself, so nothing is saved or turned.
  const quietRunRef = useRef(0);
  const spreadRef = useRef(pageLayout);

  /** Move the book without it counting as reading. The newest move decides when it is over. */
  const moveQuietly = useCallback(async (rendition: Rendition, move: () => Promise<unknown>) => {
    const run = ++quietRunRef.current;
    openingRef.current = true;
    try {
      await move();
      await new Promise<void>((resolve) => {
        setTimeout(resolve, QUIET_MS);
      });
    } finally {
      if (run === quietRunRef.current && renditionRef.current === rendition) {
        openingRef.current = false;
      }
    }
  }, []);
  const jumpRunRef = useRef(0);
  /** True while a jump is moving the book; a late resize must not put the old place back. */
  const jumpingRef = useRef(false);
  /** Go somewhere, report the landing, then say the jump is over (unless a newer one began). */
  const finishJump = useCallback(async (go: () => Promise<unknown>) => {
    const run = ++jumpRunRef.current;
    jumpingRef.current = true;
    try {
      await go();
      // A resize may still be settling (a side panel just opened); nothing is reported until then.
      while (openingRef.current && run === jumpRunRef.current) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, QUIET_MS);
        });
      }
      pushPositionRef.current?.();
    } catch {
      // a stale target or a dead link: stays where it is
    }
    if (run === jumpRunRef.current) {
      jumpingRef.current = false;
      jumpCallbacksRef.current.onJumpEnd?.();
    }
  }, []);
  const jump = useCallback(
    (rendition: Rendition, target: string) => {
      jumpCallbacksRef.current.onJumpStart?.();
      void finishJump(() => rendition.display(target));
    },
    [finishJump],
  );
  const layout = display.layout;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    // The shell drops the bytes when it hides or replaces the book.
    if (!data?.byteLength) {
      return;
    }
    let cancelled = false;
    const listeners = new AbortController();
    const { signal } = listeners;
    openingRef.current = true;
    quietRunRef.current += 1;
    paintedRef.current = new Map();
    host.replaceChildren();

    const resumePosition = liveRef.current ?? initial;
    const resumeCfi = resumePosition?.cfi ?? lastCfiRef.current;

    const opened = openEpubBook(data);
    const { book } = opened;
    bookRef.current = book;
    const fonts = readerFontCss(document);
    const timeout = visibleTimeout(OPEN_TIMEOUT_MS);
    let flushScroll: (() => void) | null = null;

    const release = () => {
      cancelled = true;
      timeout.stop();
      listeners.abort();
      openingRef.current = false;
      pushPositionRef.current = null;
      if (renditionRef.current) {
        destroyRendition(renditionRef.current);
      }
      opened.dispose();
      bookRef.current = null;
      renditionRef.current = null;
      paintedRef.current = new Map();
      host.replaceChildren();
    };

    const open = async () => {
      await opened.ready;
      if (cancelled) {
        return;
      }
      directionRef.current = opened.direction();
      onDirectionRef.current?.(directionRef.current);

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
        spread: layout === "pages" && pageLayout === "double" ? "always" : "none",
        // Book scripts can't run either way; see frameNeedsScriptFlag().
        allowScriptedContent: frameNeedsScriptFlag(),
      });
      renditionRef.current = rendition;
      spreadRef.current = pageLayout;
      hardenRendition(rendition, opened);

      const scrollers = new WeakMap<Document, HTMLElement | null>();
      const innerScroller = (doc: Document | null | undefined) => {
        if (!doc) {
          return null;
        }
        let found = scrollers.get(doc);
        if (found === undefined) {
          found = findScrollableElement(doc);
          scrollers.set(doc, found);
        }
        return found;
      };

      let lastLabel: string | null = null;
      let reported = false;
      const publish = (position: EpubPosition) => {
        const previous = liveRef.current;
        liveRef.current = position;
        lastCfiRef.current = position.cfi ?? null;
        const label = labelAt(tocLabelsRef.current, position.spineIndex);
        if (label !== lastLabel) {
          lastLabel = label;
          onChapterLabelRef.current?.(label);
        }
        if (
          !reported ||
          previous?.spineIndex !== position.spineIndex ||
          previous.charOffset !== position.charOffset ||
          previous.cfi !== position.cfi
        ) {
          reported = true;
          onPositionRef.current(position);
        }
      };

      const reportPosition = (location: EpubLocation) => {
        // Opening/restore relocated events must not auto-save — they often fire at
        // chapter top and would clobber a mid-chapter continue-here (D050).
        if (openingRef.current || cancelled) {
          return;
        }
        const spineIndex = location.start.index;
        const chapterLen = chapterLengthAt(spineCountsRef.current, spineIndex);
        const contents =
          getRenditionContents(rendition).find((item) => item.sectionIndex === spineIndex) ??
          getRenditionContents(rendition)[0];
        const charOffset = charOffsetWithinChapter({
          chapterLen,
          location: location.start,
          scroll: readEpubScrollMetrics(
            host,
            contents?.window,
            getManagerContainer(rendition),
            innerScroller(contents?.document),
          ),
          atEnd: location.atEnd,
          fromCfi: charOffsetFromContents({ contents, cfi: location.start.cfi, chapterLen }),
        });
        publish({ spineIndex, charOffset, cfi: location.start.cfi });
      };

      const pushFromCurrentLocation = () => {
        const loc = asEpubLocation(rendition.currentLocation());
        if (loc) {
          reportPosition(loc);
        }
      };
      pushPositionRef.current = pushFromCurrentLocation;

      let duringScroll: ReturnType<typeof setTimeout> | undefined;
      let afterScroll: ReturnType<typeof setTimeout> | undefined;
      const finishScroll = () => {
        clearTimeout(duringScroll);
        clearTimeout(afterScroll);
        duringScroll = undefined;
        afterScroll = undefined;
        pushFromCurrentLocation();
      };
      const onStageScroll = () => {
        if (openingRef.current || layout !== "scroll") {
          return;
        }
        clearTimeout(afterScroll);
        afterScroll = setTimeout(finishScroll, SCROLL_STOP_MS);
        duringScroll ??= setTimeout(() => {
          duringScroll = undefined;
          pushFromCurrentLocation();
        }, SCROLL_REPORT_MS);
      };
      flushScroll = () => {
        if (afterScroll !== undefined) {
          finishScroll();
        }
      };
      signal.addEventListener("abort", () => {
        clearTimeout(duringScroll);
        clearTimeout(afterScroll);
      });

      const turn = (step: -1 | 1) => {
        if (!openingRef.current) {
          void (step > 0 ? rendition.next() : rendition.prev()).catch(() => {
            // stays on the current page
          });
        }
      };
      const swipe = {
        enabled: () => displayRef.current.layout === "pages",
        direction: () => directionRef.current,
        turn,
        signal,
      };
      bindSwipe(host, swipe);

      const activateHighlight = (contents: EpubContents, x: number, y: number) => {
        const win = contents.window;
        if (!win) {
          return;
        }
        for (const { id, position } of highlightsRef.current.toReversed()) {
          if (!paintedRef.current.has(id) || !cfiInSection(position.cfi, contents)) {
            continue;
          }
          let boxes: Array<DOMRect>;
          try {
            boxes = Array.from(contents.range?.(position.cfi).getClientRects() ?? []);
          } catch {
            continue;
          }
          const hit = boxes.find(
            (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
          );
          if (hit) {
            onHighlightActivateRef.current?.(id, toViewport(hit, win));
            return;
          }
        }
      };

      rendition.on("relocated", reportPosition);

      rendition.on("attached", () => {
        getManagerContainer(rendition)?.addEventListener("scroll", onStageScroll, {
          passive: true,
          signal,
        });
      });

      rendition.hooks.content.register((contents: EpubContents) => {
        const { document: doc, window: win } = contents;
        if (!doc || !win) {
          return;
        }
        if (fonts) {
          const style = doc.createElement("style");
          style.textContent = fonts;
          doc.head.append(style);
        }
        paintThemeIntoContents(contents, displayRef.current);
        bindChapterInput(doc, win, {
          signal,
          onReveal: () => interactionRef.current?.(),
          onKey: (event) => {
            readerKeyRef.current?.(event);
            handleKey(event, doc);
          },
          onSelection: (selected) => {
            onSelectionChangeRef.current?.(selected ? selectionInContents(contents) : null);
          },
          onLink: (target) => jump(rendition, target),
          onTap: (x, y) => activateHighlight(contents, x, y),
        });
        bindSwipe(doc, swipe);
        innerScroller(doc)?.addEventListener("scroll", onStageScroll, { passive: true, signal });
      });

      applyReaderChrome(rendition, displayRef.current);

      const nav = await book.loaded.navigation;
      if (cancelled) {
        return;
      }
      const toc = nav.toc ?? [];
      tocLabelsRef.current = buildTocLabels(book, toc);
      spineLabelsRef.current = buildSpineLabels(book, toc);
      onOutlineRef.current?.(buildOutline(toc), spineLabelsRef.current);

      const restoredCfi = await restoreEpubPosition({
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

      openingRef.current = false;
      setReady(true);
      onReadyRef.current?.();
      // First save-eligible report only after restore finished. The restored passage is the
      // place: reading it back from the screen would move it a line or a page each time.
      const restored = restoredCfi && resumePosition ? resumePosition.spineIndex : null;
      const chapterLen = chapterLengthAt(spineCountsRef.current, restored ?? 0);
      const fromCfi =
        restored !== null && restoredCfi
          ? charOffsetFromContents({
              contents: getRenditionContents(rendition).find(
                (item) => item.sectionIndex === restored,
              ),
              cfi: restoredCfi,
              chapterLen,
            })
          : null;
      if (restored !== null && restoredCfi && fromCfi !== null) {
        const finished = (resumePosition?.charOffset ?? 0) >= chapterLen;
        publish({
          spineIndex: restored,
          charOffset: finished ? chapterLen : fromCfi,
          cfi: restoredCfi,
        });
      } else {
        pushFromCurrentLocation();
      }
    };

    void (async () => {
      let slow = false;
      try {
        await Promise.race([
          open(),
          timeout.promise.catch((error_: unknown) => {
            slow = true;
            throw error_;
          }),
        ]);
      } catch {
        if (!cancelled) {
          const message = slow ? SLOW_ERROR : OPEN_ERROR;
          release();
          setFailure({ data, message });
          onErrorRef.current?.(message);
        }
      } finally {
        timeout.stop();
      }
    })();

    return () => {
      if (!cancelled) {
        // Leaving within a moment of the last scroll must not lose it.
        flushScroll?.();
        release();
      }
      setReady(false);
    };
    // pageLayout updates go through rendition.spread() below — remounting would lose place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, layout]);

  // Update facing pages without reopening the book when only the spread preference changes.
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!rendition || !ready || layout !== "pages") {
      return;
    }
    if (spreadRef.current === pageLayout) {
      return;
    }
    spreadRef.current = pageLayout;
    const cfi = liveRef.current?.cfi;
    void moveQuietly(rendition, async () => {
      rendition.spread(pageLayout === "double" ? "always" : "none");
      await rendition.display(cfi);
    }).catch(() => {
      // keep whatever is on screen
    });
  }, [pageLayout, layout, ready, moveQuietly]);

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
    if (!ready || !rendition) {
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
    const cfi = liveRef.current?.cfi;
    applyReaderChrome(rendition, display);
    if (!reflow || !cfi) {
      return;
    }
    openingRef.current = true;
    let stale = false;
    const timer = setTimeout(() => {
      // A newly chosen font may still be downloading; measure the page once it is here.
      void waitForFontFace(getRenditionContents(rendition), FONT_STACKS[display.fontFace])
        .then(() => {
          if (stale) {
            return;
          }
          return moveQuietly(rendition, () => rendition.display(cfi));
        })
        .catch(() => {
          // Keep the mounted passage if a publisher CFI cannot be restored.
        });
    }, 120);
    return () => {
      stale = true;
      clearTimeout(timer);
      if (renditionRef.current === rendition) {
        openingRef.current = false;
      }
    };
  }, [display, ready, moveQuietly]);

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
      // Still settling, or a jump is under way (opening Contents resizes the page, and a chapter
      // picked within the delay must win): look again shortly.
      if (openingRef.current || jumpingRef.current) {
        scheduleResize();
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
      const cfi = liveRef.current?.cfi;
      void moveQuietly(rendition, async () => {
        rendition.resize(w, h);
        await rendition.display(cfi);
      }).catch(() => recoverIfBlank(rendition));
    };

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    function scheduleResize() {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(resize, 80);
    }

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
  }, [ready, layout, moveQuietly]);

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
    const { position } = jumpTo;
    const host = hostRef.current;
    void finishJump(() =>
      position.cfi || !host
        ? rendition.display(
            position.cfi ?? book.spine.get(position.spineIndex)?.href ?? undefined,
          )
        : // No cfi (e.g. a paper log converted from %): find the character in the chapter.
          moveQuietly(rendition, () =>
            restoreEpubPosition({
              rendition,
              book,
              host,
              initial: position,
              resumeCfi: null,
              spineCharCounts: spineCountsRef.current,
              cancelled: () => renditionRef.current !== rendition,
            }),
          ),
    );
  }, [jumpTo, ready, moveQuietly, finishJump]);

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
      // Focus is on the chrome (not inside the book iframe) — still turn/scroll.
      handleKey(e, getRenditionContents(renditionRef.current)[0]?.document ?? null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // handleKey reads live state through refs, so it never needs rebinding.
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

  /**
   * Keys pressed inside a chapter never reach our window listener, so chapters call this too
   * (pages → turn, scroll → scroll).
   */
  function handleKey(e: KeyboardEvent, doc: Document | null) {
    const rendition = renditionRef.current;
    if (!rendition || openingRef.current || shouldIgnoreReaderKey(e)) {
      return;
    }
    if (displayRef.current.layout !== "pages") {
      scrollReader(e, doc);
      return;
    }
    const step = pageTurnFor(e.key, directionRef.current);
    if (step === 0) {
      return;
    }
    e.preventDefault();
    void (step > 0 ? rendition.next() : rendition.prev());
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
        jump(rendition, hit.cfi);
      },
      goToOutline: (item) => {
        const rendition = renditionRef.current;
        if (!rendition || !item.href) {
          return;
        }
        jump(rendition, item.href);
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
  }, [apiRef, jump]);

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

/** `epubcfi(/6/4!/…)` names the chapter by its even step after the slash. */
function cfiInSection(cfi: string, contents: EpubContents): boolean {
  const step = /^epubcfi\(\/\d+\/(\d+)/.exec(cfi)?.[1];
  return step !== undefined && Number(step) / 2 - 1 === contents.sectionIndex;
}

type EpubSpineSection = {
  index: number;
  load: (request?: unknown) => Promise<unknown>;
  search?: (query: string) => Array<{ cfi: string; excerpt: string }>;
  find?: (query: string) => Array<{ cfi: string; excerpt: string }>;
};
