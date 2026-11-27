"use client";

import { useEffect, useRef, useState } from "react";
import ePub, { type Book, type NavItem, type Rendition } from "epubjs";
import { BookOpen, ChevronLeft, ChevronRight, GalleryVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL } from "@/lib/highlight-colors";
import type { EpubPosition } from "@/lib/progress";
import { cn } from "@/lib/utils";

export type EpubReadMode = "pages" | "scroll";

type EpubHighlight = Pick<Highlight, "id" | "color"> & {
  position: { cfi: string; spineIndex?: number };
};

type Props = {
  data: ArrayBuffer;
  initial: EpubPosition | null;
  highlights: EpubHighlight[];
  onPosition: (position: EpubPosition) => void;
  tocOpen: boolean;
  onTocOpenChange: (open: boolean) => void;
  /** External jump (e.g. leave Skim → restore Read point). Token must change each jump. */
  jumpTo?: { position: EpubPosition; token: number } | null;
  onTextSelected?: (selection: { text: string; cfiRange: string; spineIndex: number }) => void;
};

export function EpubReader({
  data,
  initial,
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
  const paintedRef = useRef<Map<string, string>>(new Map()); // id → cfi
  const lastCfiRef = useRef<string | null>(initial?.cfi ?? null);
  const [toc, setToc] = useState<NavItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<EpubReadMode>("pages");
  const onPositionRef = useRef(onPosition);
  const onTextSelectedRef = useRef(onTextSelected);

  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);

  useEffect(() => {
    onTextSelectedRef.current = onTextSelected;
  }, [onTextSelected]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    setReady(false);
    paintedRef.current = new Map();

    const book = ePub(data.slice(0));
    bookRef.current = book;
    const rendition = book.renderTo(host, {
      width: "100%",
      height: "100%",
      flow: mode === "scroll" ? "scrolled-doc" : "paginated",
      allowScriptedContent: false,
    });
    renditionRef.current = rendition;

    rendition.themes.default({
      body: {
        "font-family": "Literata, Georgia, serif",
        "line-height": "1.65",
        padding: "0 4% !important",
      },
      a: { color: "inherit" },
    });

    rendition.on("relocated", (location: { start: { index: number; cfi: string } }) => {
      lastCfiRef.current = location.start.cfi;
      onPositionRef.current({
        spineIndex: location.start.index,
        charOffset: 0,
        cfi: location.start.cfi,
      });
    });

    rendition.on("selected", (cfiRange: string, contents: { window?: Window }) => {
      const text = contents.window?.getSelection()?.toString().trim() ?? "";
      if (!text) return;
      const loc = rendition.currentLocation() as { start?: { index?: number } } | null;
      const spineIndex = loc?.start?.index ?? 0;
      // Leave the selection painted so the reader can see it before tapping Highlight
      onTextSelectedRef.current?.({ text, cfiRange, spineIndex });
    });

    void (async () => {
      try {
        await book.ready;
        if (cancelled) return;
        const nav = await book.loaded.navigation;
        setToc(nav.toc ?? []);
        const resume = lastCfiRef.current ?? initial?.cfi;
        if (resume) {
          await rendition.display(resume);
        } else if (typeof initial?.spineIndex === "number") {
          const item = book.spine.get(initial.spineIndex);
          await rendition.display(item?.href ?? undefined);
        } else {
          await rendition.display();
        }
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setError("Couldn't open this EPUB.");
      }
    })();

    return () => {
      cancelled = true;
      rendition.destroy();
      void book.destroy();
      bookRef.current = null;
      renditionRef.current = null;
      paintedRef.current = new Map();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mode]);

  // Restore after Skim → Read (D102)
  useEffect(() => {
    if (!jumpTo || !ready) return;
    const rendition = renditionRef.current;
    const book = bookRef.current;
    if (!rendition || !book) return;
    void (async () => {
      try {
        if (jumpTo.position.cfi) {
          await rendition.display(jumpTo.position.cfi);
        } else {
          const item = book.spine.get(jumpTo.position.spineIndex);
          await rendition.display(item?.href ?? undefined);
        }
      } catch {
        // ignore bad resume target
      }
    })();
  }, [jumpTo?.token, ready]); // eslint-disable-line react-hooks/exhaustive-deps -- token is the jump signal

  // Paint / refresh in-book highlights whenever the list changes
  useEffect(() => {
    const rendition = renditionRef.current;
    if (!ready || !rendition) return;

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
      if (!cfi) continue;
      if (paintedRef.current.get(h.id) === cfi) continue;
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
        // Bad/stale CFI — leave it in the list panel only
      }
    }
  }, [highlights, ready]);

  useEffect(() => {
    if (mode !== "pages") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") void renditionRef.current?.next();
      if (e.key === "ArrowLeft") void renditionRef.current?.prev();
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
        <div ref={hostRef} className="min-h-0 flex-1 bg-card" />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-background px-3 py-2">
          <div className="flex items-center gap-1">
            {mode === "pages" ? (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Previous"
                  disabled={!ready}
                  onClick={() => void renditionRef.current?.prev()}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Next"
                  disabled={!ready}
                  onClick={() => void renditionRef.current?.next()}
                >
                  <ChevronRight />
                </Button>
              </>
            ) : (
              <span className="px-1 text-sm text-muted-foreground">Scroll</span>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-2", mode === "pages" && "bg-secondary")}
              aria-pressed={mode === "pages"}
              onClick={() => setMode("pages")}
              title="Paginated"
            >
              <BookOpen />
              <span className="hidden sm:inline">Pages</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-2", mode === "scroll" && "bg-secondary")}
              aria-pressed={mode === "scroll"}
              onClick={() => setMode("scroll")}
              title="Continuous scroll"
            >
              <GalleryVertical />
              <span className="hidden sm:inline">Scroll</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TocList({
  items,
  onSelect,
  depth = 0,
}: {
  items: NavItem[];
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
