"use client";

import { useEffect, useRef, useState } from "react";
import ePub from 'epubjs';
import type { Book, NavItem, Rendition } from 'epubjs';
import { ALargeSmall, ChevronLeft, ChevronRight } from "lucide-react";
import { EpubDisplayOptions } from "@/components/reader/epub-display-options";
import type {
  EpubAlign,
  EpubBookTheme,
  EpubDisplaySettings,
  EpubFontFace,
  EpubReadMode,
} from "@/components/reader/epub-types";
import {
  charOffsetFromContents,
  charOffsetWithinChapter,
  findScrollableElement,
  readEpubScrollMetrics,
} from "@/components/reader/epub-char-offset";
import {
  applyEpubCharOffsetScroll,
  displayEpubWithFallback,
  hostHasEpubContent,
  waitForElementSize,
  waitForEpubLayout,
} from "@/components/reader/epub-open";
import { FONT_STACKS, THEME_STYLES, paintThemeIntoContents, safeDestroyEpubBook, themeCss } from '@/components/reader/epub-theme';
import type { EpubContentsLike } from '@/components/reader/epub-theme';
import { Button } from "@/components/ui/button";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL } from "@/lib/highlight-colors";
import type { EpubPosition } from "@/lib/progress";
import { cn } from "@/lib/utils";
import "./epub-host.css";

export type { EpubAlign, EpubBookTheme, EpubFontFace, EpubReadMode } from "@/components/reader/epub-types";

type EpubHighlight = Pick<Highlight, "id" | "color"> & {
  position: { cfi: string; spineIndex?: number };
};

type Props = {
  data: ArrayBuffer;
  initial: EpubPosition | null;
  /** Server spine character counts (D084) — needed for in-chapter save/compare. */
  spineCharCounts?: Array<number>;
  highlights: Array<EpubHighlight>;
  onPosition: (position: EpubPosition) => void;
  tocOpen: boolean;
  onTocOpenChange: (open: boolean) => void;
  jumpTo?: { position: EpubPosition; token: number } | null;
  onTextSelected?: (selection: { text: string; cfiRange: string; spineIndex: number }) => void;
};

const FONT_MIN = 80;
const FONT_MAX = 160;
const FONT_STEP = 10;
const LINE_MIN = 80;
const LINE_MAX = 160;
const LINE_STEP = 10;
const SPACING_MIN = 0;
const SPACING_MAX = 4;
const SPACING_STEP = 0.5;

/** Server spine char count for one chapter; books without counts fall back to a flat estimate. */
function chapterLengthAt(spineCounts: Array<number>, spineIndex: number): number {
  const counted = spineCounts[spineIndex];
  return typeof counted === "number" && counted > 0 ? counted : 10_000;
}

function applyReaderChrome(rendition: Rendition, settings: EpubDisplaySettings) {
  const { theme, fontFace, fontPct } = settings;
  const { bg, fg } = THEME_STYLES[theme];
  for (const name of ["light", "dark", "sepia"] as const) {
    rendition.themes.registerCss(name, themeCss({ ...settings, theme: name }));
  }
  rendition.themes.select(theme);
  // Only force body ink/paper in dark/sepia — light keeps publisher art
  const themesApi = rendition.themes as Rendition["themes"] & {
    removeOverride?: (name: string) => void;
  };
  if (theme !== "light") {
    themesApi.override("color", fg, true);
    themesApi.override("background", bg, true);
    themesApi.override("background-color", bg, true);
  } else {
    themesApi.removeOverride?.("color");
    themesApi.removeOverride?.("background");
    themesApi.removeOverride?.("background-color");
  }
  const stack = FONT_STACKS[fontFace];
  if (stack) {
    rendition.themes.override("font-family", stack, true);
    rendition.themes.font(stack);
  }
  rendition.themes.fontSize(`${fontPct}%`);

  const contentsList = (
    rendition as Rendition & { getContents?: () => Array<EpubContentsLike> }
  ).getContents?.();
  if (Array.isArray(contentsList)) {
    for (const c of contentsList) {paintThemeIntoContents(c, settings);}
  }
}

export function EpubReader({
  data,
  initial,
  spineCharCounts = [],
  highlights,
  onPosition,
  tocOpen,
  onTocOpenChange,
  jumpTo,
  onTextSelected,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  const paintedRef = useRef<Map<string, string>>(new Map());
  const lastCfiRef = useRef<string | null>(initial?.cfi ?? null);
  const spineCountsRef = useRef(spineCharCounts);
  /**
   * Inner scroll owner resolved once per chapter document. Scanning the whole
   * chapter DOM on every scroll tick is too expensive to repeat.
   */
  const scrollOwnerRef = useRef<{ document: Document | null; element: HTMLElement | null }>({
    document: null,
    element: null,
  });
  const [toc, setToc] = useState<Array<NavItem>>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [mode, setMode] = useState<EpubReadMode>("scroll");
  const [fontPct, setFontPct] = useState(100);
  const [fontFace, setFontFace] = useState<EpubFontFace>("serif");
  const [bookTheme, setBookTheme] = useState<EpubBookTheme>("light");
  const [lineHeightPct, setLineHeightPct] = useState(100);
  const [letterSpacing, setLetterSpacing] = useState(0);
  const [align, setAlign] = useState<EpubAlign>("left");

  const onPositionRef = useRef(onPosition);
  const onTextSelectedRef = useRef(onTextSelected);
  const displayRef = useRef<EpubDisplaySettings>({
    theme: "light",
    fontFace: "serif",
    fontPct: 100,
    lineHeightPct: 100,
    letterSpacing: 0,
    align: "left",
  });

  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);

  useEffect(() => {
    onTextSelectedRef.current = onTextSelected;
  }, [onTextSelected]);

  useEffect(() => {
    spineCountsRef.current = spineCharCounts;
  }, [spineCharCounts]);

  useEffect(() => {
    displayRef.current = {
      theme: bookTheme,
      fontFace,
      fontPct,
      lineHeightPct,
      letterSpacing,
      align,
    };
  }, [bookTheme, fontFace, fontPct, lineHeightPct, letterSpacing, align]);

  // Blocks resize while the first display is in flight (epub.js #1384 → blank host)
  const openingRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {return;}
    let cancelled = false;
    openingRef.current = true;
    setReady(false);
    setError(null);
    paintedRef.current = new Map();
    host.replaceChildren();

    // openAs binary: ArrayBuffer must stay in-archive (never HTTP for container.xml)
    const book = ePub(data.slice(0), { openAs: "binary" });
    bookRef.current = book;

    void (async () => {
      try {
        await book.ready;
        if (cancelled) {return;}

        const size = await waitForElementSize(host, { cancelled: () => cancelled });
        if (cancelled) {return;}

        const rendition = book.renderTo(host, {
          width: size.width,
          height: size.height,
          // scrolled-doc is far more reliable than continuous (avoids empty container races)
          manager: "default",
          flow: mode === "scroll" ? "scrolled-doc" : "paginated",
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

        type EpubManager = {
          container?: HTMLElement;
          scrollTop?: number;
        };
        type EpubContentsPos = {
          window?: Window;
          document?: Document;
          content?: Element;
          range?: (cfi: string) => Range;
        };

        const getManager = () =>
          (rendition as Rendition & { manager?: EpubManager }).manager ?? null;

        const managerContainer = () => getManager()?.container ?? null;

        const reportPosition = (location: {
          start: {
            index: number;
            cfi: string;
            displayed?: { page: number; total: number };
          };
          atEnd?: boolean;
        }) => {
          lastCfiRef.current = location.start.cfi;
          // Opening/restore relocated events must not auto-save — they often fire at
          // chapter top and would clobber a mid-chapter continue-here (D050).
          if (openingRef.current) {return;}

          const spineIndex = location.start.index;
          const chapterLen = chapterLengthAt(spineCountsRef.current, spineIndex);
          const contentsList = (
            rendition as Rendition & {
              getContents?: () => Array<EpubContentsPos> | EpubContentsPos;
            }
          ).getContents?.();
          const first = Array.isArray(contentsList) ? contentsList[0] : contentsList;
          const fromCfi = charOffsetFromContents({
            contents: first,
            cfi: location.start.cfi,
            chapterLen,
          });
          const doc = first?.document ?? first?.window?.document ?? null;
          if (doc && doc !== scrollOwnerRef.current.document) {
            scrollOwnerRef.current = { document: doc, element: findScrollableElement(doc) };
          }
          const mgr = getManager();
          // Pick the scroller with the largest range (stage OR publisher inner div)
          const scroll = readEpubScrollMetrics(
            host,
            first?.window,
            mgr?.container ?? null,
            doc && doc === scrollOwnerRef.current.document
              ? scrollOwnerRef.current.element
              : undefined,
          );
          const charOffset = charOffsetWithinChapter({
            chapterLen,
            location: location.start,
            scroll,
            atEnd: location.atEnd,
            fromCfi,
          });
          onPositionRef.current({
            spineIndex,
            charOffset,
            cfi: location.start.cfi,
          });
        };

        const pushFromCurrentLocation = () => {
          const loc = rendition.currentLocation() as
            | {
                start?: {
                  index: number;
                  cfi: string;
                  displayed?: { page: number; total: number };
                };
                atEnd?: boolean;
              }
            | null;
          if (loc?.start?.cfi) {reportPosition(loc as never);}
        };

        let scrollTick = false;
        const onStageScroll = () => {
          if (openingRef.current) {return;}
          if (scrollTick) {return;}
          scrollTick = true;
          requestAnimationFrame(() => {
            scrollTick = false;
            pushFromCurrentLocation();
          });
        };

        const bindStageScroll = () => {
          const container = managerContainer() ?? host.querySelector(".epub-container");
          if (!container || (container as HTMLElement).dataset.rsScrollBound === "1") {return;}
          (container as HTMLElement).dataset.rsScrollBound = "1";
          container.addEventListener("scroll", onStageScroll, { passive: true });
        };

        rendition.on("relocated", reportPosition);

        rendition.hooks.content.register((contents: EpubContentsLike & { window?: Window; document?: Document }) => {
          paintThemeIntoContents(contents, displayRef.current);
          bindStageScroll();
          const win = contents.window;
          if (win) {win.addEventListener("scroll", onStageScroll, { passive: true });}
          // McGraw-style chapters scroll an inner overflow:auto node, not the stage
          const inner = findScrollableElement(contents.document ?? win?.document);
          if (inner && inner.dataset.rsScrollBound !== "1") {
            inner.dataset.rsScrollBound = "1";
            inner.addEventListener("scroll", onStageScroll, { passive: true });
          }
        });

        applyReaderChrome(rendition, displayRef.current);

        rendition.on("selected", (cfiRange: string, contents: { window?: Window }) => {
          const text = contents.window?.getSelection()?.toString().trim() ?? "";
          if (!text) {return;}
          const loc = rendition.currentLocation() as { start?: { index?: number } } | null;
          const spineIndex = loc?.start?.index ?? 0;
          onTextSelectedRef.current?.({ text, cfiRange, spineIndex });
        });

        const nav = await book.loaded.navigation;
        if (cancelled) {return;}
        setToc(nav.toc ?? []);

        const resume = lastCfiRef.current ?? initial?.cfi;
        await displayEpubWithFallback({
          display: (target) => rendition.display(target),
          hasContent: () => hostHasEpubContent(host),
          resolveSpineHref: (spineIndex) => book.spine.get(spineIndex)?.href ?? undefined,
          cfi: resume,
          spineIndex: initial?.spineIndex,
        });

        if (cancelled) {return;}

        // Do NOT resize here — that clears views before location sticks (epub.js #1384).
        if (!hostHasEpubContent(host)) {
          await rendition.display();
        }

        // scrolled-doc often paints at chapter top even when display(cfi) "succeeded".
        // Wait for iframe expand, re-apply CFI, then force scroll from charOffset.
        await waitForEpubLayout({ cancelled: () => cancelled });
        if (cancelled) {return;}

        if (resume) {
          try {
            await rendition.display(resume);
          } catch {
            // keep whatever is on screen
          }
          await waitForEpubLayout({ cancelled: () => cancelled, attempts: 3 });
        }

        if (
          !cancelled &&
          initial &&
          typeof initial.charOffset === "number" &&
          initial.charOffset > 0
        ) {
          const chapterLen = chapterLengthAt(spineCountsRef.current, initial.spineIndex);
          for (let i = 0; i < 8 && !cancelled; i++) {
            const contentsList = (
              rendition as Rendition & {
                getContents?: () => Array<EpubContentsPos> | EpubContentsPos;
              }
            ).getContents?.();
            const first = Array.isArray(contentsList) ? contentsList[0] : contentsList;
            const inner = findScrollableElement(first?.document ?? first?.window?.document);
            const applied =
              applyEpubCharOffsetScroll({
                container: inner,
                charOffset: initial.charOffset,
                chapterLen,
              }) ||
              applyEpubCharOffsetScroll({
                container: managerContainer(),
                charOffset: initial.charOffset,
                chapterLen,
              });
            if (applied) {break;}
            await waitForEpubLayout({ cancelled: () => cancelled, attempts: 1 });
          }
        }

        bindStageScroll();

        if (!cancelled) {
          openingRef.current = false;
          setReady(true);
          // First save-eligible report only after restore finished
          pushFromCurrentLocation();
        }
      } catch {
        openingRef.current = false;
        if (!cancelled) {setError("Couldn't open this EPUB.");}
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
      scrollOwnerRef.current = { document: null, element: null };
      host.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mode]);

  useEffect(() => {
    const rendition = renditionRef.current;
    if (!ready || !rendition || openingRef.current) {return;}
    applyReaderChrome(rendition, displayRef.current);
  }, [bookTheme, fontPct, fontFace, lineHeightPct, letterSpacing, align, ready]);

  useEffect(() => {
    const host = hostRef.current;
    if (!ready || !host) {return;}

    const recoverIfBlank = (rendition: Rendition) => {
      if (hostHasEpubContent(host)) {return;}
      const cfi = lastCfiRef.current;
      void rendition.display(cfi || undefined).catch(() => {
        void rendition.display();
      });
    };

    const resize = () => {
      if (openingRef.current) {return;}
      const rendition = renditionRef.current;
      if (!rendition || typeof rendition.resize !== "function") {return;}
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w < 80 || h < 120) {return;}
      try {
        rendition.resize(w, h);
        // #1384: resize can wipe views — put the chapter back if the container is empty
        recoverIfBlank(rendition);
      } catch {
        // destroyed mid-resize
      }
    };

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleResize = () => {
      if (debounceTimer) {clearTimeout(debounceTimer);}
      debounceTimer = setTimeout(resize, 80);
    };

    // Delay first resize until after the paint that set ready — never during open
    const boot = setTimeout(resize, 100);
    const ro = new ResizeObserver(scheduleResize);
    ro.observe(host);
    window.addEventListener("resize", scheduleResize);
    return () => {
      clearTimeout(boot);
      if (debounceTimer) {clearTimeout(debounceTimer);}
      ro.disconnect();
      window.removeEventListener("resize", scheduleResize);
    };
  }, [ready, mode]);

  useEffect(() => {
    if (!jumpTo || !ready) {return;}
    const rendition = renditionRef.current;
    const book = bookRef.current;
    if (!rendition || !book) {return;}
    void (async () => {
      try {
        if (jumpTo.position.cfi) {
          await rendition.display(jumpTo.position.cfi);
        } else {
          const item = book.spine.get(jumpTo.position.spineIndex);
          await rendition.display(item?.href ?? undefined);
        }
      } catch {
        // ignore
      }
    })();
  }, [jumpTo?.token, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const rendition = renditionRef.current;
    if (!ready || !rendition) {return;}

    const nextIds = new Set(highlights.map((h) => h.id));
    for (const [id, cfi] of paintedRef.current) {
      if (!nextIds.has(id)) {
        try {
          rendition.annotations.remove(cfi, "highlight");
        } catch {
          // already gone
        }
        paintedRef.current.delete(id);
      }
    }

    for (const h of highlights) {
      const cfi = h.position.cfi;
      if (!cfi) {continue;}
      if (paintedRef.current.get(h.id) === cfi) {continue;}
      if (paintedRef.current.has(h.id)) {
        try {
          rendition.annotations.remove(paintedRef.current.get(h.id)!, "highlight");
        } catch {
          // ignore
        }
      }
      try {
        rendition.annotations.highlight(
          cfi,
          { id: h.id },
          undefined,
          `hl-${h.color}`,
          {
            fill: HIGHLIGHT_FILL[h.color as HighlightColor] ?? HIGHLIGHT_FILL.yellow,
            "fill-opacity": "1",
            "mix-blend-mode": "normal",
          },
        );
        paintedRef.current.set(h.id, cfi);
      } catch {
        // Bad/stale CFI
      }
    }
  }, [highlights, ready]);

  useEffect(() => {
    if (mode !== "pages") {return;}
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {void renditionRef.current?.next();}
      if (e.key === "ArrowLeft") {void renditionRef.current?.prev();}
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  async function goToHref(href: string) {
    await renditionRef.current?.display(href);
    onTocOpenChange(false);
  }

  if (error) {
    return <p className="p-8 text-center text-destructive">{error}</p>;
  }

  return (
    <div className="relative flex h-full min-h-0">
      {tocOpen ? (
        <aside className="absolute inset-y-0 left-0 z-10 flex w-[min(100%,280px)] flex-col border-r bg-background shadow-sm sm:static sm:shadow-none">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <p className="text-sm font-medium">Contents</p>
            <Button variant="ghost" size="sm" onClick={() => onTocOpenChange(false)}>
              Close
            </Button>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Table of contents">
            {toc.length === 0 ? (
              <p className="px-2 py-3 text-sm text-muted-foreground">No table of contents.</p>
            ) : (
              <TocList items={toc} onSelect={goToHref} />
            )}
          </nav>
        </aside>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div
          ref={hostRef}
          className={cn("epub-host min-h-0 flex-1", THEME_STYLES[bookTheme].host)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-background px-3 py-2">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous chapter"
              disabled={!ready}
              onClick={() => void renditionRef.current?.prev()}
            >
              <ChevronLeft />
            </Button>
            <span className="px-1 text-sm text-muted-foreground">
              {mode === "scroll" ? "Scroll" : "Pages"}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next chapter"
              disabled={!ready}
              onClick={() => void renditionRef.current?.next()}
            >
              <ChevronRight />
            </Button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setDisplayOpen(true)}
            title="Display options"
          >
            <ALargeSmall />
            Display
          </Button>
        </div>
      </div>

      <EpubDisplayOptions
        open={displayOpen}
        onOpenChange={setDisplayOpen}
        mode={mode}
        onModeChange={setMode}
        bookTheme={bookTheme}
        onBookThemeChange={setBookTheme}
        fontFace={fontFace}
        onFontFaceChange={setFontFace}
        fontPct={fontPct}
        onFontPctChange={setFontPct}
        lineHeightPct={lineHeightPct}
        onLineHeightPctChange={setLineHeightPct}
        letterSpacing={letterSpacing}
        onLetterSpacingChange={setLetterSpacing}
        align={align}
        onAlignChange={setAlign}
        fontMin={FONT_MIN}
        fontMax={FONT_MAX}
        fontStep={FONT_STEP}
        lineMin={LINE_MIN}
        lineMax={LINE_MAX}
        lineStep={LINE_STEP}
        spacingMin={SPACING_MIN}
        spacingMax={SPACING_MAX}
        spacingStep={SPACING_STEP}
      />
    </div>
  );
}

function TocList({
  items,
  onSelect,
  depth = 0,
}: {
  items: Array<NavItem>;
  onSelect: (href: string) => void;
  depth?: number;
}) {
  return (
    <ul className={depth ? "ml-3 border-l pl-2" : undefined}>
      {items.map((item) => (
        <li key={`${item.id ?? item.href}-${item.label}`}>
          <button
            type="button"
            className="w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted"
            style={{ paddingLeft: 8 + depth * 4 }}
            onClick={() => item.href && onSelect(item.href)}
          >
            {item.label}
          </button>
          {item.subitems && item.subitems.length > 0 ? (
            <TocList items={item.subitems} onSelect={onSelect} depth={depth + 1} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
