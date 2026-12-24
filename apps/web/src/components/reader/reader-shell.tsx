"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  Check,
  CircleAlert,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  LayoutGrid,
  List,
  Moon,
  MoreHorizontal,
  NotebookPen,
  RefreshCw,
  Save,
  ScanSearch,
  Search,
  StickyNote,
  SlidersHorizontal,
  Sun,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Popover } from "radix-ui";
import { R5Banner, useIsOnline } from "@/components/library/library-ui";
import { AnnotationsPanel } from "@/components/reader/annotations-panel";
import type { AnnotationsTab } from "@/components/reader/annotations-panel";
import { EpubReader } from "@/components/reader/epub-reader";
import type { EpubSelection } from "@/components/reader/epub-reader";
import type { EpubDisplaySettings } from "@/components/reader/epub-types";
import { LogReadingDialog } from "@/components/reader/log-reading-dialog";
import {
  effectivePageLayout,
  pdfSpreadPages,
  SPREAD_MIN_WIDTH,
} from "@/components/reader/page-layout";
import type { PageLayout } from "@/components/reader/page-layout";
import { ReaderLoadingSkeleton } from "@/components/reader/reader-loading-skeleton";
import { EpubDisplayControls, PdfDisplayControls } from "@/components/reader/reader-display-panel";
import { ReaderViewControls } from "@/components/reader/reader-view-controls";
import { PdfReader, PDF_ZOOM_MAX, PDF_ZOOM_MIN } from "@/components/reader/pdf-reader";
import { PdfThumbnailGrid, releasePdfThumbnails } from "@/components/reader/pdf-thumbnail-grid";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useReaderFullscreen } from "@/hooks/use-reader-fullscreen";
import type {
  PdfFit,
  PdfReadMode,
  PdfBookSelection,
  ReaderApi,
  ReaderOutlineItem,
  ReaderSearchHit,
  ReaderSearchResult,
  ReaderSelection,
} from "@/components/reader/reader-contract";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAnnotations } from "@/hooks/use-annotations";
import { useProgressSaver } from "@/hooks/use-progress-saver";
import type { ReadingIntent } from "@/hooks/use-progress-saver";
import { useReaderDisplaySaver } from "@/hooks/use-reader-display-saver";
import type { PdfDisplaySettings } from "@/lib/reader-preferences";
import { useReadingSession } from "@/hooks/use-reading-session";
import { useSyncPoll } from "@/hooks/use-sync-poll";
import { api } from "@/lib/api";
import type { Book, Highlight, HighlightColor } from "@/lib/api";
import { downloadBookFile } from "@/lib/download-book";
import { HIGHLIGHT_DOT, HIGHLIGHT_LABEL, HIGHLIGHT_ORDER } from "@/lib/highlight-colors";
import type { PdfHighlightRect } from "@/lib/highlight-colors";
import { newIdempotencyKey } from "@/lib/idempotency";
import {
  formatPlaceLabel,
  formatProgressLabel,
  isPdfPosition,
  percentFromPosition,
  isPositionBehind,
  positionFromUnknown,
} from "@/lib/progress";
import type { EpubPosition, ProgressPayload, ProgressPosition, SaveStatus } from "@/lib/progress";
import { readReaderDisplay, readPdfDisplay, readerPreferences } from "@/lib/reader-preferences";
import { cn } from "@/lib/utils";
import "./reader.css";

type ReaderBook = Book & { spineCharCounts?: Array<number> };

type PdfHighlightView = Highlight & {
  position: { page: number; rects?: Array<PdfHighlightRect> };
};
type EpubHighlightView = Highlight & {
  position: { cfi: string; spineIndex?: number };
};

type AuxPanel = "contents" | "annotations";
/** PDF Contents views: the document outline or the page thumbnail grid. */
type ContentsView = "outline" | "pages";

/** Is `a` further into the book than `b`? */
function positionAhead(a: ProgressPosition, b: ProgressPosition): boolean {
  if (isPdfPosition(a) && isPdfPosition(b)) {
    return a.page > b.page;
  }
  if (!isPdfPosition(a) && !isPdfPosition(b)) {
    if (a.spineIndex !== b.spineIndex) {
      return a.spineIndex > b.spineIndex;
    }
    return a.charOffset > b.charOffset;
  }
  return false;
}

function isPdfHighlight(h: Highlight): h is PdfHighlightView {
  return (
    typeof h.position === "object" &&
    h.position !== null &&
    "page" in h.position &&
    typeof (h.position as { page: unknown }).page === "number"
  );
}

function isEpubHighlight(h: Highlight): h is EpubHighlightView {
  return (
    typeof h.position === "object" &&
    h.position !== null &&
    "cfi" in h.position &&
    typeof (h.position as { cfi?: unknown }).cfi === "string"
  );
}

/** Plain sentence for each save state; the dot carries the colour. */
function saveStatusText(status: SaveStatus): string {
  if (status === "pending") {
    return "Saving soon…";
  }
  if (status === "saving") {
    return "Saving…";
  }
  if (status === "saved") {
    return "Saved";
  }
  if (status === "error") {
    return "Couldn't save";
  }
  return "";
}

export function ReaderShell({ bookId }: { bookId: string }) {
  const router = useRouter();
  const [book, setBook] = useState<ReaderBook | null>(null);
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState(0);
  const [readyPhase, setReadyPhase] = useState<"opening" | "restoring" | "ready">("opening");
  const [initialProgress, setInitialProgress] = useState<ProgressPayload | null>(null);
  const [livePosition, setLivePosition] = useState<ProgressPosition | null>(null);
  const [furthestPosition, setFurthestPosition] = useState<ProgressPosition | null>(null);
  const [chapterLabel, setChapterLabel] = useState<string | null>(null);
  const [outline, setOutline] = useState<Array<ReaderOutlineItem>>([]);
  const [spineLabels, setSpineLabels] = useState<Record<number, string>>({});

  const [display, setDisplay] = useState<EpubDisplaySettings | null>(null);
  const displaySaver = useReaderDisplaySaver(bookId);
  const storedPreferences = useRef<Record<string, unknown>>({});
  const [pdfMode, setPdfMode] = useState<PdfReadMode>("scroll");
  const [pdfFit, setPdfFit] = useState<PdfFit>("width");
  const [pdfZoom, setPdfZoom] = useState(1.15);
  const [pdfDark, setPdfDark] = useState(false);
  const [pdfPageLayout, setPdfPageLayout] = useState<PageLayout>("single");
  const [pdfPageCount, setPdfPageCount] = useState(0);
  const [pdfHasText, setPdfHasText] = useState(true);
  /** The reader's open pdf.js document, reused for Contents thumbnails (D085). */
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  /** Chosen PDF Contents view; null follows the default (outline when the PDF has one). */
  const [contentsView, setContentsView] = useState<ContentsView | null>(null);
  const [stageWidth, setStageWidth] = useState(0);

  const [panel, setPanel] = useState<AuxPanel | null>(null);
  const [annotationsTab, setAnnotationsTab] = useState<AnnotationsTab>("notes");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResult, setSearchResult] = useState<ReaderSearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [isWide, setIsWide] = useState(false);

  const [selection, setSelection] = useState<ReaderSelection | null>(null);
  const [highlightBusy, setHighlightBusy] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [noteEditor, setNoteEditor] = useState<
    | { kind: "location"; position: ProgressPosition | null }
    | { kind: "highlight"; text: string; position: ProgressPosition }
    | { kind: "passage"; text: string; position: ProgressPosition; selection: ReaderSelection }
    | null
  >(null);
  const [noteBody, setNoteBody] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const noteRequest = useRef({ key: "", highlightKey: "", highlightId: null as string | null });

  const readerApiRef = useRef<ReaderApi | null>(null);
  const searchAbort = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const panelTriggerRef = useRef<HTMLElement | null>(null);
  const afterToolsClose = useRef<(() => void) | null>(null);

  /** Where to return when leaving Skim (D102). */
  const skimReturnRef = useRef<ProgressPosition | null>(null);
  const [jumpTo, setJumpTo] = useState<{ position: ProgressPosition; token: number } | null>(null);

  useEffect(() => {
    if (!pdfDoc) {
      return;
    }
    return () => releasePdfThumbnails(pdfDoc);
  }, [pdfDoc]);

  const {
    status,
    error,
    lastSaved,
    setLastSaved,
    adoptServerProgress,
    scheduleAutoSave,
    saveNow,
    retry,
    flushAuto,
    intent,
    setIntent,
  } = useProgressSaver(bookId);
  const annotations = useAnnotations(bookId);
  const { highlights, bookmarks, notes } = annotations;
  const isOnline = useIsOnline();
  useReadingSession(bookId, readyPhase === "ready");

  const { banner, dismissBanner } = useSyncPoll({
    bookId: book && bytes ? bookId : null,
    livePosition,
    onAnnotations: annotations.merge,
  });

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const stage = document.getElementById("reading-stage");
    if (!stage) {
      return;
    }
    const update = () => setStageWidth(stage.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [book, bytes]);

  const keepFullscreenChrome =
    Boolean(panel) ||
    displayOpen ||
    menuOpen ||
    toolsOpen ||
    logOpen ||
    Boolean(noteEditor) ||
    Boolean(selection);
  const fullscreen = useReaderFullscreen(keepFullscreenChrome);

  // ---------- open the book ----------

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [{ book: meta }, { progress }, globalSettings, bookSettings] = await Promise.all([
          api<{ book: ReaderBook }>(`/books/${bookId}`),
          api<{ progress: ProgressPayload | null }>(`/books/${bookId}/progress`),
          api<{ settings: { preferences: unknown } | null }>("/settings/reading").catch(() => ({
            settings: null,
          })),
          api<{ settings: { preferences: unknown } | null }>(`/books/${bookId}/settings`).catch(
            () => ({ settings: null }),
          ),
        ]);
        if (cancelled) {
          return;
        }
        setBook(meta);
        // Per-book overrides win over account defaults, separately for each format.
        const preferences =
          bookSettings.settings?.preferences ?? globalSettings.settings?.preferences;
        storedPreferences.current =
          preferences && typeof preferences === "object"
            ? (preferences as Record<string, unknown>)
            : {};
        setDisplay(readReaderDisplay(preferences));
        const pdfPreferences = readPdfDisplay(preferences);
        setPdfMode(pdfPreferences.mode);
        setPdfFit(pdfPreferences.fit);
        setPdfZoom(pdfPreferences.zoom);
        setPdfDark(pdfPreferences.darkRender);
        setPdfPageLayout(pdfPreferences.pageLayout);
        if (progress) {
          setInitialProgress(progress);
          setLastSaved(progress);
          setLivePosition(progress.currentPosition);
          setFurthestPosition(progress.furthestPosition);
        }
        const file = await downloadBookFile(bookId, (loaded, total) => {
          if (cancelled) {
            return;
          }
          setDownloadPct(
            total && total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0,
          );
        });
        if (cancelled) {
          return;
        }
        if (file.format !== meta.format) {
          setLoadError("This file doesn't match the book format in your library.");
          return;
        }
        setBytes(file.bytes);
        setReadyPhase("restoring");
      } catch (error_) {
        if (!cancelled) {
          setLoadError(error_ instanceof Error ? error_.message : "Couldn't open this book.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookId, setLastSaved]);

  const onPosition = useCallback(
    (position: ProgressPosition) => {
      setLivePosition(position);
      if (intent === "read") {
        setFurthestPosition((previous) =>
          !previous || positionAhead(position, previous) ? position : previous,
        );
      }
      scheduleAutoSave(position);
    },
    [intent, scheduleAutoSave],
  );

  function updateDisplay(next: EpubDisplaySettings) {
    setDisplay(next);
    storedPreferences.current = { ...storedPreferences.current, ...readerPreferences(next) };
    displaySaver.schedule(storedPreferences.current);
  }

  function updatePdfDisplay(change: Partial<PdfDisplaySettings>) {
    const next = {
      mode: pdfMode,
      fit: pdfFit,
      zoom: pdfZoom,
      darkRender: pdfDark,
      pageLayout: pdfPageLayout,
      ...change,
    };
    setPdfMode(next.mode);
    setPdfFit(next.fit);
    setPdfZoom(next.zoom);
    setPdfDark(next.darkRender);
    setPdfPageLayout(next.pageLayout);
    storedPreferences.current = { ...storedPreferences.current, version: 1, pdf: next };
    displaySaver.schedule(storedPreferences.current);
  }

  // ---------- panels ----------

  const openPanel = useCallback((next: AuxPanel) => {
    setMenuOpen(false);
    setToolsOpen(false);
    setDisplayOpen(false);
    setPanel(next);
    setSearchQuery("");
    setSearchResult(null);
    setSearching(false);
    if (next === "contents") {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, []);

  const closePanel = useCallback(() => {
    setPanel(null);
    setSelection(null);
    const trigger = panelTriggerRef.current;
    if (trigger && document.contains(trigger)) {
      trigger.focus();
    }
    panelTriggerRef.current = null;
  }, []);

  function changeSearchQuery(value: string) {
    setSearchQuery(value);
    setSearchResult(null);
    setSearching(value.trim().length >= 2);
  }

  const togglePanel = useCallback(
    (next: AuxPanel, trigger?: HTMLElement | null) => {
      if (trigger) {
        panelTriggerRef.current = trigger;
      }
      if (panel === next) {
        closePanel();
      } else {
        openPanel(next);
      }
    },
    [panel, closePanel, openPanel],
  );

  // Debounced in-book search; results replace the contents list while a query exists.
  useEffect(() => {
    if (panel !== "contents") {
      return;
    }
    const query = searchQuery.trim();
    searchAbort.current?.abort();
    if (query.length < 2) {
      return;
    }
    const reader = readerApiRef.current;
    if (!reader) {
      return;
    }
    const controller = new AbortController();
    searchAbort.current = controller;
    const timer = window.setTimeout(() => {
      void reader
        .search(query, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setSearchResult(result);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSearchResult({ hits: [], note: "Search couldn't run right now. Try again." });
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearching(false);
          }
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [panel, searchQuery, readyPhase]);

  // Escape closes the top-most overlay, innermost first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      if (selection) {
        setSelection(null);
        event.preventDefault();
        return;
      }
      if (panel && isWide && !noteEditor && !displayOpen && !menuOpen) {
        closePanel();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selection, panel, closePanel, isWide, noteEditor, displayOpen, menuOpen]);

  // ---------- progress ----------

  async function handleSave() {
    try {
      const saved = await saveNow(livePosition ?? undefined);
      if (!saved) {
        return;
      }
      setFurthestPosition(saved.furthestPosition);
      if (intent === "skim" && livePosition) {
        skimReturnRef.current = livePosition;
      }
      // Continue-here and furthest both follow an explicit Save (D108).
      toast.success("Continue point saved here");
      setMenuOpen(false);
    } catch {
      toast.error(error ?? "Couldn't save progress.");
    }
  }

  const handleIntentChange = useCallback(
    (next: ReadingIntent) => {
      if (next === "skim" && intent === "read") {
        skimReturnRef.current = livePosition;
        setIntent("skim");
        return;
      }
      if (next === "read" && intent === "skim") {
        const back = skimReturnRef.current;
        skimReturnRef.current = null;
        setIntent("read");
        if (back) {
          setLivePosition(back);
          setJumpTo({ position: back, token: Date.now() });
          // Restore continue-here to the pre-skim Read point (keeps the furthest mark)
          void saveNow(back, { preserveFurthest: true }).catch(() => {
            /* Save status exposes retry. */
          });
        }
        return;
      }
      setIntent(next);
    },
    [intent, livePosition, saveNow, setIntent],
  );

  function jumpToPosition(position: ProgressPosition) {
    setLivePosition(position);
    setJumpTo({ position, token: Date.now() });
  }

  // ---------- annotations ----------

  function openNoteEditor() {
    setNoteError(null);
    setNoteBody("");
    setMenuOpen(false);
    setToolsOpen(false);
    noteRequest.current = {
      key: newIdempotencyKey(),
      highlightKey: newIdempotencyKey(),
      highlightId: null,
    };
    setNoteEditor({ kind: "location", position: livePosition });
  }

  function openPassageNote(target: ProgressPosition, text: string) {
    if (!selection) {
      return;
    }
    setNoteError(null);
    setNoteBody("");
    setMenuOpen(false);
    setSelection(null);
    noteRequest.current = {
      key: newIdempotencyKey(),
      highlightKey: newIdempotencyKey(),
      highlightId: null,
    };
    setNoteEditor({ kind: "passage", text, position: target, selection });
  }

  function openHighlightNote(highlight: Highlight) {
    const position = positionFromUnknown(highlight.position);
    if (!position) {
      return;
    }
    noteRequest.current = { key: newIdempotencyKey(), highlightKey: "", highlightId: highlight.id };
    setNoteBody("");
    setNoteError(null);
    setNoteEditor({ kind: "highlight", text: highlight.textSnapshot, position });
  }

  async function saveNote() {
    if (!noteEditor || !noteBody.trim() || noteSaving) {
      return;
    }
    const place = noteEditor.position;
    if (!place) {
      setNoteError("Wait for the book to open, then try again.");
      return;
    }
    setNoteSaving(true);
    setNoteError(null);
    try {
      if (noteEditor.kind === "passage" && !noteRequest.current.highlightId) {
        const picked = noteEditor.selection;
        const { highlight } = await api<{ highlight: Highlight }>(`/books/${bookId}/highlights`, {
          method: "POST",
          body: {
            textSnapshot: picked.text.slice(0, 2000),
            color: "yellow",
            position:
              picked.format === "pdf"
                ? { page: picked.page, rects: picked.rects }
                : { cfi: picked.cfiRange, spineIndex: picked.spineIndex },
          },
          idempotencyKey: noteRequest.current.highlightKey,
        });
        noteRequest.current.highlightId = highlight.id;
      }
      await api(`/books/${bookId}/notes`, {
        method: "POST",
        body: {
          body: noteBody.trim(),
          position: place,
          highlightId: noteRequest.current.highlightId,
        },
        idempotencyKey: noteRequest.current.key,
      });
      toast.success("Note saved");
      setNoteEditor(null);
      setNoteBody("");
      readerApiRef.current?.clearSelection?.();
      setAnnotationsTab("notes");
      await annotations.invalidate();
      openPanel("annotations");
    } catch (error_) {
      // Draft stays in the textarea so Retry re-sends the same text.
      setNoteError(error_ instanceof Error ? error_.message : "Couldn't save the note.");
    } finally {
      setNoteSaving(false);
    }
  }

  async function addBookmark() {
    if (bookmarkBusy) {
      return;
    }
    if (!livePosition) {
      toast.error("Wait for the book to open, then try again.");
      return;
    }
    setBookmarkBusy(true);
    try {
      const place = formatPlaceLabel(livePosition, spineLabels);
      await api(`/books/${bookId}/bookmarks`, {
        method: "POST",
        body: { position: livePosition, label: null },
        idempotencyKey: newIdempotencyKey(),
      });
      await annotations.invalidate();
      setMenuOpen(false);
      setAnnotationsTab("bookmarks");
      openPanel("annotations");
      toast.success(`Bookmarked ${place}`);
    } catch (error_) {
      toast.error(error_ instanceof Error ? error_.message : "Couldn't add bookmark.");
    } finally {
      setBookmarkBusy(false);
    }
  }

  const highlightSelection = useCallback(
    async (color: HighlightColor) => {
      if (!selection) {
        return;
      }
      setHighlightBusy(true);
      try {
        await api(`/books/${bookId}/highlights`, {
          method: "POST",
          body: {
            textSnapshot: selection.text.slice(0, 2000),
            position:
              selection.format === "pdf"
                ? { page: selection.page, rects: selection.rects }
                : { cfi: selection.cfiRange, spineIndex: selection.spineIndex },
            color,
          },
          idempotencyKey: newIdempotencyKey(),
        });
        toast.success("Highlight saved");
        readerApiRef.current?.clearSelection?.();
        setSelection(null);
        await annotations.invalidate();
      } catch (error_) {
        toast.error(error_ instanceof Error ? error_.message : "Couldn't save the highlight.");
      } finally {
        setHighlightBusy(false);
      }
    },
    [bookId, selection, annotations],
  );

  const handleEpubSelection = useCallback((picked: EpubSelection | null) => {
    setSelection(picked ? { format: "epub", ...picked } : null);
  }, []);

  const handlePdfSelection = useCallback((picked: PdfBookSelection | null) => {
    setSelection(picked && picked.text ? { format: "pdf", ...picked } : null);
  }, []);

  // ---------- derived ----------

  const percent = livePosition
    ? percentFromPosition({
        position: livePosition,
        totalPages: book?.totalPages ?? null,
        spineCharCounts: book?.spineCharCounts,
        totalChars: book?.totalChars,
      })
    : (initialProgress?.percentComplete ?? 0);
  const furthestPercent = Math.max(
    lastSaved?.percentComplete ?? 0,
    furthestPosition && book
      ? percentFromPosition({
          position: furthestPosition,
          totalPages: book.totalPages,
          spineCharCounts: book.spineCharCounts,
          totalChars: book.totalChars,
        })
      : (initialProgress?.percentComplete ?? 0),
  );
  const furthestAhead = furthestPercent > percent + 0.5;

  const label = book
    ? book.format === "pdf"
      ? formatProgressLabel({
          format: "pdf",
          position: livePosition,
          percentComplete: percent,
          totalPages: book.totalPages,
        })
      : `${chapterLabel ?? (livePosition && !isPdfPosition(livePosition) ? `Chapter ${livePosition.spineIndex + 1}` : "Reading")} · ${Math.round(percent)}%`
    : "";

  const initialPage =
    initialProgress && isPdfPosition(initialProgress.currentPosition)
      ? initialProgress.currentPosition.page
      : 1;
  const initialEpub =
    initialProgress && !isPdfPosition(initialProgress.currentPosition)
      ? (initialProgress.currentPosition as EpubPosition)
      : null;

  const bookmarkedPages = useMemo(
    () =>
      new Set(
        bookmarks
          .map((b) =>
            b.position &&
            typeof b.position === "object" &&
            "page" in b.position &&
            typeof (b.position as { page: unknown }).page === "number"
              ? (b.position as { page: number }).page
              : null,
          )
          .filter((p): p is number => p !== null),
      ),
    [bookmarks],
  );

  const activePage = livePosition && isPdfPosition(livePosition) ? livePosition.page : 1;
  const annotationCount = highlights.length + bookmarks.length + notes.length;

  // ---------- full-page states ----------

  if (loadError) {
    return (
      <div className="reader-shell">
        <header className="reader-topbar">
          <div className="reader-topbar-left">
            <Button
              variant="ghost"
              size="sm"
              className="reader-back"
              aria-label="Back to Library"
              onClick={() => router.push("/library")}
            >
              <ArrowLeft />
              <span className="reader-back-label">Back to library</span>
            </Button>
            <span className="reader-topbar-divider" aria-hidden="true" />
            <div className="reader-title-block">
              <div className="reader-title-row">
                <h1 className="reader-title">{book?.title ?? "Couldn’t open book"}</h1>
                {book?.author ? <span className="reader-author">{book.author}</span> : null}
              </div>
            </div>
          </div>
        </header>
        <div className="reader-state-page">
          <div className="reader-state-box" role="alert">
            <span className="reader-state-icon" aria-hidden="true">
              <CircleAlert />
            </span>
            <h1>This book didn&apos;t open</h1>
            <p>
              {loadError} Your notes and highlights stay safe in your library. Try again, or go back
              to the shelf.
            </p>
            <div className="reader-state-actions">
              <Button variant="outline" asChild>
                <Link href="/library">Back to library</Link>
              </Button>
              <Button onClick={() => window.location.reload()}>
                <RefreshCw />
                Try again
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!book || !bytes) {
    const downloading = !bytes;
    return (
      <div className="reader-shell">
        <header className="reader-topbar">
          <div className="reader-topbar-left">
            <Button
              variant="ghost"
              size="sm"
              className="reader-back"
              aria-label="Back to Library"
              onClick={() => router.push("/library")}
            >
              <ArrowLeft />
              <span className="reader-back-label">Back to library</span>
            </Button>
            <span className="reader-topbar-divider" aria-hidden="true" />
            <div className="reader-title-block">
              {book ? (
                <div className="reader-title-row">
                  <h1 className="reader-title">{book.title}</h1>
                  {book.author ? <span className="reader-author">{book.author}</span> : null}
                </div>
              ) : (
                <span className="reader-loading-bar" aria-hidden="true" />
              )}
              <p className="reader-meta">
                <span className="reader-location">Preparing your place</span>
              </p>
            </div>
          </div>
        </header>
        <ReaderLoadingSkeleton
          title={downloading && !book ? "Fetching your book" : "Opening book…"}
          detail={
            downloading && !book
              ? "Getting the file from your library."
              : "Setting up the pages and your reading settings."
          }
          downloadPct={downloading ? downloadPct : undefined}
        />
      </div>
    );
  }

  const usingDisplay = display ?? readReaderDisplay(null);
  const canSpread = stageWidth >= SPREAD_MIN_WIDTH;
  const epubPageLayout = effectivePageLayout(
    usingDisplay.pageLayout,
    usingDisplay.layout,
    stageWidth,
  );
  const pdfEffectiveLayout = effectivePageLayout(pdfPageLayout, pdfMode, stageWidth);
  const pdfVisiblePages = pdfSpreadPages(activePage, pdfPageCount, pdfEffectiveLayout);
  const pdfLastVisible = pdfVisiblePages.at(-1) ?? activePage;
  const readMode = book.format === "pdf" ? pdfMode : usingDisplay.layout;
  const preferredPageLayout = book.format === "pdf" ? pdfPageLayout : usingDisplay.pageLayout;

  const contentsPanel = (
    <ContentsPanel
      book={book}
      outline={outline}
      pageCount={pdfPageCount}
      currentPage={activePage}
      visiblePages={pdfVisiblePages}
      pdfDoc={pdfDoc}
      thumbnailsReady={readyPhase === "ready"}
      view={contentsView ?? (outline.length > 0 ? "outline" : "pages")}
      onViewChange={setContentsView}
      searchQuery={searchQuery}
      onSearchQueryChange={changeSearchQuery}
      searchResult={searchResult}
      searching={searching}
      searchInputRef={searchInputRef}
      onJumpOutline={(item) => {
        readerApiRef.current?.goToOutline?.(item);
        if (!isWide) {
          closePanel();
        }
      }}
      onJumpHit={(hit) => {
        readerApiRef.current?.jumpToHit(hit);
        if (!isWide) {
          closePanel();
        }
      }}
    />
  );

  const displayControls =
    book.format === "epub" ? (
      <EpubDisplayControls display={usingDisplay} onChange={updateDisplay} />
    ) : (
      <PdfDisplayControls
        page={activePage}
        pageCount={pdfPageCount}
        onGoToPage={(page) => {
          readerApiRef.current?.goToPage?.(page);
        }}
        zoom={pdfZoom}
        onZoomChange={(zoom) => {
          updatePdfDisplay({
            fit: "custom",
            zoom: Math.min(PDF_ZOOM_MAX, Math.max(PDF_ZOOM_MIN, zoom)),
          });
        }}
        fit={pdfFit}
        onFitChange={(fit) => updatePdfDisplay({ fit })}
        mode={pdfMode}
        pageLayout={pdfPageLayout}
        canSpread={canSpread}
        darkRender={pdfDark}
        onDarkRenderChange={(darkRender) => updatePdfDisplay({ darkRender })}
      />
    );

  const readerDark = book.format === "pdf" ? pdfDark : usingDisplay.theme === "dark";

  function toggleReaderDark() {
    if (book?.format === "pdf") {
      updatePdfDisplay({ darkRender: !pdfDark });
    } else {
      updateDisplay({ ...usingDisplay, theme: readerDark ? "light" : "dark" });
    }
  }

  return (
    <div
      className={cn(
        "reader-shell",
        fullscreen.hidden && "chrome-hidden",
        fullscreen.active && "is-fullscreen",
        fullscreen.active && !panel && "reader-immersive",
        selection && "has-selection",
      )}
      data-reader-theme={readerDark ? "dark" : "light"}
      onPointerMove={fullscreen.reveal}
      onPointerDown={fullscreen.reveal}
      onFocus={fullscreen.reveal}
      onBlur={fullscreen.reveal}
    >
      {/* ---------- top bar ---------- */}
      <header className="reader-topbar">
        <div className="reader-topbar-left">
          <Button
            variant="ghost"
            size="sm"
            className="reader-back"
            aria-label="Back to Library"
            onClick={() => router.push("/library")}
          >
            <ArrowLeft />
            <span className="reader-back-label">Back to library</span>
          </Button>
          <span className="reader-topbar-divider" aria-hidden="true" />
          <div className="reader-title-block">
            <div className="reader-title-row">
              <h1 className="reader-title" title={book.title}>
                {book.title}
              </h1>
              {book.author ? <span className="reader-author">{book.author}</span> : null}
            </div>
            <p className="reader-meta" role="status" aria-live="polite">
              {status === "saved" ? (
                <Check className="reader-save-check" aria-hidden="true" />
              ) : (
                <span className="reader-save-dot" data-state={status} aria-hidden="true" />
              )}
              <span className="reader-location font-mono tabular-nums">{label}</span>
              {status !== "idle" ? (
                <>
                  {label ? (
                    <span className="reader-meta-sep" aria-hidden="true">
                      ·
                    </span>
                  ) : null}
                  <span className="reader-save-text" data-state={status}>
                    {saveStatusText(status)}
                  </span>
                </>
              ) : null}
              {status === "error" ? (
                <button type="button" className="reader-inline-retry" onClick={retry}>
                  Try again
                </button>
              ) : null}
            </p>
          </div>
        </div>

        <div className="reader-topbar-right">
          <div className="reader-intent" role="group" aria-label="Reading intent">
            <Button
              variant="ghost"
              size="sm"
              className={cn("reader-intent-button", intent === "read" && "is-active")}
              aria-label="Read"
              aria-pressed={intent === "read"}
              title="Read — your progress can rise"
              onClick={() => handleIntentChange("read")}
            >
              <BookOpen />
              <span className="reader-wide-only">Read</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={cn("reader-intent-button", intent === "skim" && "is-active")}
              aria-label="Skim"
              aria-pressed={intent === "skim"}
              title="Skim — browse without raising your progress"
              onClick={() => handleIntentChange("skim")}
            >
              <ScanSearch />
              <span className="reader-wide-only">Skim</span>
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "reader-tool-button reader-desktop-tool",
              panel === "contents" && "is-active",
            )}
            aria-label="Contents"
            aria-expanded={panel === "contents"}
            onClick={(event) => togglePanel("contents", event.currentTarget)}
          >
            <List />
            <span className="reader-wide-only">Contents</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "reader-tool-button reader-desktop-tool",
              panel === "annotations" && "is-active",
            )}
            aria-label="Annotations"
            aria-expanded={panel === "annotations"}
            onClick={(event) => togglePanel("annotations", event.currentTarget)}
          >
            <NotebookPen />
            <span className="reader-wide-only">Annotations</span>
            {annotationCount > 0 ? (
              <span className="reader-count" aria-hidden="true">
                {annotationCount}
              </span>
            ) : null}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className={cn("reader-tool-button", readerDark && "is-active")}
            aria-label={readerDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={readerDark}
            onClick={toggleReaderDark}
            title={readerDark ? "Switch reader to light mode" : "Switch reader to dark mode"}
          >
            {readerDark ? <Sun /> : <Moon />}
            <span className="reader-wide-only">{readerDark ? "Light" : "Dark"}</span>
          </Button>

          <Popover.Root open={displayOpen && isWide} onOpenChange={setDisplayOpen}>
            <Popover.Trigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="reader-tool-button reader-desktop-tool"
                aria-label="Display settings"
              >
                <span className="reader-display-glyph" aria-hidden="true">
                  Aa
                </span>
                <span className="reader-wide-only">Display</span>
              </Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="end"
                sideOffset={8}
                collisionPadding={12}
                style={{ zIndex: 60 }}
                className="reader-display-menu"
                aria-label="Display settings"
                data-reader-overlay
                data-reader-theme={readerDark ? "dark" : "light"}
              >
                <div className="reader-display-head">
                  <div className="flex flex-col gap-0.5">
                    <span>Display</span>
                    <span className="reader-display-sub">
                      {book.format === "pdf" ? "Fixed pages" : "Reflowable book"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Close display settings"
                    onClick={() => setDisplayOpen(false)}
                  >
                    <X />
                  </Button>
                </div>
                {displayControls}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          <Button
            variant="outline"
            size="sm"
            className="reader-save-button"
            aria-label="Save progress"
            disabled={!livePosition || status === "saving"}
            onClick={() => void handleSave()}
            title="Save your exact current place"
          >
            <Save />
            <span className="reader-wide-only">Save progress</span>
          </Button>

          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="More reading actions"
                className="reader-tool-button"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-60"
              data-reader-theme={readerDark ? "dark" : "light"}
            >
              <DropdownMenuLabel>Reading</DropdownMenuLabel>
              <DropdownMenuItem
                disabled={bookmarkBusy || !livePosition}
                onSelect={() => void addBookmark()}
              >
                <BookmarkPlus />
                {livePosition
                  ? `Bookmark ${formatPlaceLabel(livePosition, spineLabels)}`
                  : "Bookmark this place"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={openNoteEditor} disabled={!livePosition}>
                <StickyNote /> Add note here
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleSave()}>
                <Save /> Save progress
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  setLogOpen(true);
                }}
              >
                <BookOpen /> Log paper reading…
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => {
                  setAnnotationsTab("highlights");
                  openPanel("annotations");
                }}
              >
                <Highlighter /> Highlights
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setAnnotationsTab("bookmarks");
                  openPanel("annotations");
                }}
              >
                <BookmarkIcon /> Bookmarks
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setAnnotationsTab("notes");
                  openPanel("annotations");
                }}
              >
                <StickyNote /> Notes
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => router.push("/library")}>
                <ArrowLeft /> Back to Library
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* ---------- notices ---------- */}
      {!isOnline ? (
        <div className="reader-banner-slot">
          <R5Banner role="status" tone="warning" icon={<WifiOff strokeWidth={1.75} />}>
            You&apos;re offline. Reading and saving progress need an internet connection.
          </R5Banner>
        </div>
      ) : null}
      {displaySaver.error ? (
        <div className="reader-banner-slot">
          <R5Banner
            role="alert"
            tone="danger"
            icon={<CircleAlert strokeWidth={1.75} />}
            action={
              <Button variant="outline" size="sm" onClick={displaySaver.retry}>
                <RefreshCw />
                Try again
              </Button>
            }
          >
            Couldn&apos;t save this book&apos;s display settings.
          </R5Banner>
        </div>
      ) : null}
      {banner && banner.bookId === bookId ? (
        <div
          className="reader-banner-slot"
          role="region"
          aria-label="Newer progress from another device"
        >
          <R5Banner
            tone="accent"
            icon={<BookOpen strokeWidth={1.75} />}
            action={
              <div className="reader-banner-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    jumpToPosition(banner.position);
                    dismissBanner();
                    toast.success(`Moved to ${banner.label}`);
                  }}
                >
                  Move there
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Dismiss sync notice"
                  onClick={dismissBanner}
                >
                  <X />
                </Button>
              </div>
            }
          >
            Newer progress on {banner.deviceLabel}:{" "}
            <strong className="font-mono font-semibold">{banner.label}</strong>. You&apos;re at{" "}
            <span className="font-mono">{label}</span>.
          </R5Banner>
        </div>
      ) : null}

      {book.format === "pdf" && !pdfHasText ? (
        <div className="reader-banner-slot is-note" role="note">
          <R5Banner tone="info" icon={<CircleAlert strokeWidth={1.75} />}>
            This page has no selectable text. Search can still find text on other pages; page
            bookmarks and notes remain available.
          </R5Banner>
        </div>
      ) : null}

      {/* ---------- workspace ---------- */}
      <div className="reader-workspace">
        {/* ---------- contents panel (left desktop dock) ---------- */}
        {isWide && panel === "contents" ? (
          <aside
            className="reader-contents-dock bg-r5-surface border-r5-border flex h-full w-[320px] shrink-0 flex-col border-r"
            aria-label="Contents and search"
          >
            <div className="reader-panel-head">
              <div>
                <h2 className="font-sans text-[15px] font-semibold text-r5-fg">Contents</h2>
                <p className="text-r5-fg-muted mt-0.5 text-[12px]">
                  {book.format === "pdf" ? "Pages and document outline" : "Chapters and search"}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Close contents"
                onClick={closePanel}
              >
                <X />
              </Button>
            </div>
            {contentsPanel}
          </aside>
        ) : null}

        <main className="reader-stage" id="reading-stage" tabIndex={-1}>
          <div className="reader-surface">
            {book.format === "pdf" ? (
              <PdfReader
                data={bytes}
                initialPage={initialPage}
                highlights={highlights.filter(isPdfHighlight)}
                bookmarkedPages={bookmarkedPages}
                onPosition={onPosition}
                jumpTo={
                  jumpTo && isPdfPosition(jumpTo.position)
                    ? { page: jumpTo.position.page, token: jumpTo.token }
                    : null
                }
                mode={pdfMode}
                pageLayout={pdfEffectiveLayout}
                zoom={pdfZoom}
                onZoomChange={setPdfZoom}
                fit={pdfFit}
                darkRender={pdfDark}
                onPageCount={(count) => {
                  setPdfPageCount(count);
                }}
                onDocument={setPdfDoc}
                onOutline={setOutline}
                onTextAvailable={setPdfHasText}
                onSelectionChange={handlePdfSelection}
                onReaderInteraction={fullscreen.reveal}
                onReady={() => setReadyPhase("ready")}
                onError={setLoadError}
                apiRef={readerApiRef}
              />
            ) : (
              <EpubReader
                data={bytes}
                initial={initialEpub}
                display={usingDisplay}
                pageLayout={epubPageLayout}
                onReaderInteraction={fullscreen.reveal}
                onReaderKey={fullscreen.onKey}
                spineCharCounts={book.spineCharCounts}
                highlights={highlights.filter(isEpubHighlight)}
                onPosition={onPosition}
                onChapterLabel={setChapterLabel}
                onOutline={(items, labels) => {
                  setOutline(items);
                  setSpineLabels(labels);
                }}
                onSelectionChange={handleEpubSelection}
                onReady={() => setReadyPhase("ready")}
                onError={setLoadError}
                jumpTo={
                  jumpTo && !isPdfPosition(jumpTo.position)
                    ? { position: jumpTo.position, token: jumpTo.token }
                    : null
                }
                apiRef={readerApiRef}
              />
            )}
          </div>

          {readyPhase !== "ready" ? (
            <div className="reader-restoring reader-restoring-skeleton">
              <ReaderLoadingSkeleton
                title={readyPhase === "opening" ? "Opening book…" : "Restoring your place…"}
                detail={
                  readyPhase === "opening"
                    ? "Setting up the pages and your reading settings."
                    : initialProgress
                      ? `Picking up where you stopped${label ? ` — ${label}` : ""}.`
                      : "Opening at the beginning."
                }
              />
            </div>
          ) : null}

          {selection ? (
            <SelectionToolbar
              anchor={selection.anchor}
              text={selection.text}
              busy={highlightBusy}
              onHighlight={(color) => void highlightSelection(color)}
              onNote={() =>
                openPassageNote(
                  selection.format === "pdf"
                    ? { page: selection.page }
                    : {
                        spineIndex: selection.spineIndex,
                        charOffset: 0,
                        cfi: selection.cfiRange,
                      },
                  selection.text,
                )
              }
              onDismiss={() => {
                readerApiRef.current?.clearSelection?.();
                setSelection(null);
              }}
            />
          ) : null}

          <div className="reader-fab-wrap">
            <DropdownMenu open={toolsOpen} onOpenChange={setToolsOpen}>
              <DropdownMenuTrigger asChild>
                <Button type="button" className="reader-fab" aria-label="Open reader tools">
                  <SlidersHorizontal />
                  <span className="reader-fab-label">Reader tools</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                side="top"
                className="reader-tools-menu"
                data-reader-theme={readerDark ? "dark" : "light"}
                onCloseAutoFocus={(event) => {
                  if (afterToolsClose.current) {
                    event.preventDefault();
                    const action = afterToolsClose.current;
                    afterToolsClose.current = null;
                    requestAnimationFrame(action);
                  }
                }}
              >
                <DropdownMenuLabel>Reader tools</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => openPanel("contents")}>
                  <List /> Contents and search
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openPanel("annotations")}>
                  <NotebookPen /> Annotations
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    afterToolsClose.current = () => setDisplayOpen(true);
                    setToolsOpen(false);
                  }}
                >
                  <SlidersHorizontal /> Display settings
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={toggleReaderDark}>
                  {readerDark ? <Sun /> : <Moon />}{" "}
                  {readerDark ? "Switch to light mode" : "Switch to dark mode"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={openNoteEditor} disabled={!livePosition}>
                  <StickyNote /> Add note here
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void addBookmark()}
                  disabled={bookmarkBusy || !livePosition}
                >
                  <BookmarkPlus /> Bookmark here
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void handleSave()}
                  disabled={!livePosition || status === "saving"}
                >
                  <Save /> Save progress
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => handleIntentChange(intent === "read" ? "skim" : "read")}
                >
                  <ScanSearch /> {intent === "read" ? "Switch to Skim" : "Return to Read"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    afterToolsClose.current = () => setLogOpen(true);
                    setToolsOpen(false);
                  }}
                >
                  <BookOpen /> Log paper reading…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </main>

        <AnnotationsPanel
          mode={isWide ? "docked" : "sheet"}
          readerTheme={readerDark ? "dark" : "light"}
          bookId={bookId}
          open={panel === "annotations"}
          onOpenChange={(open) => {
            if (!open) {
              closePanel();
            }
          }}
          tab={annotationsTab}
          onTabChange={setAnnotationsTab}
          onJump={jumpToPosition}
          spineLabels={spineLabels}
          currentPosition={livePosition}
          onAddNote={openNoteEditor}
          onAddHighlightNote={openHighlightNote}
          onAddBookmark={() => void addBookmark()}
        />
      </div>

      {/* ---------- view bar + footer ---------- */}
      <div className="reader-bottom-chrome">
        <div className="reader-viewbar">
          <ReaderViewControls
            mode={readMode}
            onModeChange={(mode) => {
              if (book.format === "pdf") {
                updatePdfDisplay({ mode });
              } else {
                updateDisplay({ ...usingDisplay, layout: mode });
              }
            }}
            pageLayout={preferredPageLayout}
            onPageLayoutChange={(pageLayout) => {
              if (book.format === "pdf") {
                updatePdfDisplay({ pageLayout });
              } else {
                updateDisplay({ ...usingDisplay, pageLayout });
              }
            }}
            canSpread={canSpread}
            fullscreen={fullscreen.active}
            fullscreenBusy={fullscreen.busy}
            onFullscreen={() => void fullscreen.toggle()}
          />
        </div>
        <footer className="reader-footer" aria-label="Reading progress">
          <div className="reader-progress-rails" aria-hidden="true">
            <span className="reader-progress-furthest" style={{ width: `${furthestPercent}%` }} />
            <span className="reader-progress-current" style={{ width: `${percent}%` }} />
          </div>
          <div className="reader-footer-meta">
            <div className="reader-footer-left">
              <span className="reader-footer-place font-mono tabular-nums">
                {label || "Ready to read"}
              </span>
              {furthestAhead ? (
                <span className="reader-furthest-pill font-mono tabular-nums" title="Furthest point reached in this book">
                  <span className="reader-furthest-swatch" aria-hidden="true" />
                  Furthest: {Math.round(furthestPercent)}%
                </span>
              ) : null}
              <span className="reader-footer-mode">
                {book.format === "epub"
                  ? `${intent === "skim" ? "Skim" : "Read"} · ${
                      usingDisplay.layout === "pages"
                        ? epubPageLayout === "double"
                          ? "2 pages"
                          : "Pages"
                        : "Scroll"
                    }`
                  : `${
                      pdfMode === "pages"
                        ? pdfEffectiveLayout === "double"
                          ? "2 pages"
                          : "Pages"
                        : "Scroll"
                    } · ${Math.round(pdfZoom * 100)}%`}
              </span>
            </div>
            <div className="reader-footer-right">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={
                  book.format === "epub" && usingDisplay.layout === "scroll"
                    ? "Previous chapter"
                    : "Previous page"
                }
                disabled={
                  readyPhase !== "ready" ||
                  (book.format === "pdf" && (pdfVisiblePages[0] ?? 1) <= 1)
                }
                onClick={() => readerApiRef.current?.prev?.()}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={
                  book.format === "epub" && usingDisplay.layout === "scroll"
                    ? "Next chapter"
                    : "Next page"
                }
                disabled={
                  readyPhase !== "ready" ||
                  (book.format === "pdf" && pdfLastVisible >= pdfPageCount)
                }
                onClick={() => readerApiRef.current?.next?.()}
              >
                <ChevronRight />
              </Button>
              <span className="reader-footer-divider" aria-hidden="true" />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="reader-footer-bookmark"
                aria-label="Bookmark current location"
                title="Bookmark current location"
                disabled={bookmarkBusy || !livePosition}
                onClick={() => void addBookmark()}
              >
                <BookmarkIcon />
              </Button>
            </div>
          </div>
        </footer>
      </div>

      {/* ---------- narrow-screen panels ---------- */}
      {!isWide ? (
        <Dialog open={displayOpen} onOpenChange={setDisplayOpen}>
          <DialogContent
            className="reader-display-dialog"
            data-reader-theme={readerDark ? "dark" : "light"}
          >
            <DialogHeader>
              <DialogTitle>Display</DialogTitle>
              <DialogDescription>Adjust this book’s reading view.</DialogDescription>
            </DialogHeader>
            {displayControls}
          </DialogContent>
        </Dialog>
      ) : null}
      {!isWide ? (
        <Sheet open={panel === "contents"} onOpenChange={(open) => !open && closePanel()}>
          <SheetContent
            side="bottom"
            className="reader-sheet flex max-h-[85dvh] w-full flex-col gap-0"
            data-reader-theme={readerDark ? "dark" : "light"}
          >
            <SheetHeader className="reader-panel-head">
              <SheetTitle className="font-sans text-[15px] font-semibold text-r5-fg">
                Contents
              </SheetTitle>
              <SheetDescription className="text-r5-fg-muted text-[12.5px]">
                {book.format === "pdf" ? "Pages and document outline" : "Chapters and search"}
              </SheetDescription>
            </SheetHeader>
            {contentsPanel}
          </SheetContent>
        </Sheet>
      ) : null}

      <LogReadingDialog
        book={book}
        open={logOpen}
        onOpenChange={setLogOpen}
        currentPosition={livePosition}
        readerTheme={readerDark ? "dark" : "light"}
        beforeLog={flushAuto}
        onLogged={({ progress, movedCurrent }, { moveCurrentBack }) => {
          // If the flush failed, the server compared against an older save and may have
          // "moved forward" to a place behind this screen. Never follow that unasked (D091).
          const unaskedMoveBack =
            movedCurrent &&
            !moveCurrentBack &&
            livePosition !== null &&
            isPositionBehind(progress.currentPosition, livePosition);
          if (unaskedMoveBack) {
            setLastSaved(progress);
            scheduleAutoSave(livePosition);
          } else if (movedCurrent) {
            // The log moved the continue point: show it and cancel stale auto-saves (D091).
            adoptServerProgress(progress);
            jumpToPosition(progress.currentPosition);
          } else {
            setLastSaved(progress);
          }
        }}
      />

      {/* ---------- note editor ---------- */}
      <Dialog
        open={Boolean(noteEditor)}
        onOpenChange={(open) => {
          if (!open && !noteSaving) {
            setNoteEditor(null);
            setNoteError(null);
          }
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          data-reader-theme={readerDark ? "dark" : "light"}
        >
          <DialogHeader>
            <DialogTitle>
              {noteEditor && noteEditor.kind !== "location"
                ? "Add note to passage"
                : "Add note here"}
            </DialogTitle>
            <DialogDescription>
              {noteEditor?.kind === "passage"
                ? "Saved against this place in the book."
                : `Saved at ${
                    livePosition
                      ? formatPlaceLabel(livePosition, spineLabels)
                      : "your current place"
                  }.`}
            </DialogDescription>
          </DialogHeader>
          {noteEditor && noteEditor.kind !== "location" ? (
            <blockquote className="reader-note-quote">{noteEditor.text}</blockquote>
          ) : null}
          <label className="sr-only" htmlFor="reader-note-body">
            Note
          </label>
          <textarea
            id="reader-note-body"
            className="reader-note-textarea"
            value={noteBody}
            onChange={(event) => setNoteBody(event.target.value)}
            maxLength={5000}
            rows={5}
            placeholder="What do you want to remember?"
            autoFocus
          />
          {noteError ? (
            <p className="reader-note-error" role="alert">
              <span>{noteError} Your draft is kept.</span>
              <button
                type="button"
                className="reader-inline-retry"
                disabled={noteSaving}
                onClick={() => void saveNote()}
              >
                Try again
              </button>
            </p>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setNoteEditor(null);
                setNoteError(null);
              }}
              disabled={noteSaving}
            >
              Cancel
            </Button>
            <Button onClick={() => void saveNote()} disabled={noteSaving || !noteBody.trim()}>
              {noteSaving ? "Saving…" : "Save note"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Contents + search                                                   */
/* ------------------------------------------------------------------ */

function ContentsPanel({
  book,
  outline,
  pageCount,
  currentPage,
  visiblePages,
  pdfDoc,
  thumbnailsReady,
  view,
  onViewChange,
  searchQuery,
  onSearchQueryChange,
  searchResult,
  searching,
  searchInputRef,
  onJumpOutline,
  onJumpHit,
}: {
  book: ReaderBook;
  outline: Array<ReaderOutlineItem>;
  pageCount: number;
  currentPage: number;
  visiblePages: ReadonlyArray<number>;
  pdfDoc: PDFDocumentProxy | null;
  thumbnailsReady: boolean;
  view: ContentsView;
  onViewChange: (view: ContentsView) => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  searchResult: ReaderSearchResult | null;
  searching: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onJumpOutline: (item: ReaderOutlineItem) => void;
  onJumpHit: (hit: ReaderSearchHit) => void;
}) {
  const query = searchQuery.trim();
  const showingSearch = query.length >= 2;
  const showTabs = book.format === "pdf" && !showingSearch;
  const jumpToPage = (page: number) =>
    onJumpOutline({ id: `page-${page}`, label: `Page ${page}`, depth: 0, page });

  return (
    <>
      <div className="reader-search-wrap">
        <label className="sr-only" htmlFor="reader-search">
          Search inside the book
        </label>
        <div className="reader-search-row">
          <Search aria-hidden="true" />
          <input
            id="reader-search"
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            placeholder={book.format === "pdf" ? "Search pages…" : "Search in book…"}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            autoComplete="off"
          />
          {searchQuery ? (
            <button
              type="button"
              className="reader-search-clear"
              aria-label="Clear search"
              onClick={() => onSearchQueryChange("")}
            >
              <X />
            </button>
          ) : null}
        </div>
      </div>

      {showTabs ? <ContentsTabs view={view} onViewChange={onViewChange} /> : null}

      {showTabs && view === "pages" ? (
        pdfDoc && pageCount > 0 ? (
          <PdfThumbnailGrid
            id="contents-panel-pages"
            labelledBy="contents-tab-pages"
            pdf={pdfDoc}
            pageCount={pageCount}
            currentPage={currentPage}
            visiblePages={visiblePages}
            ready={thumbnailsReady}
            onSelect={jumpToPage}
          />
        ) : (
          <div
            className="reader-panel-body"
            role="tabpanel"
            id="contents-panel-pages"
            aria-labelledby="contents-tab-pages"
            aria-busy="true"
          >
            <p className="reader-search-status">Opening pages…</p>
          </div>
        )
      ) : (
        <div
          className="reader-panel-body"
          {...(showTabs
            ? {
                role: "tabpanel",
                id: "contents-panel-outline",
                "aria-labelledby": "contents-tab-outline",
              }
            : {})}
        >
          {showingSearch ? (
            <div className="reader-search-results" aria-live="polite">
              <p className="reader-search-status">
                {searching
                  ? "Searching…"
                  : searchResult
                    ? searchResult.hits.length === 0
                      ? `No matches for “${query}”`
                      : `${searchResult.hits.length} match${
                          searchResult.hits.length === 1 ? "" : "es"
                        }`
                    : "Searching…"}
              </p>
              {searchResult?.note ? (
                <p className="reader-search-note">{searchResult.note}</p>
              ) : null}
              <ul>
                {(searchResult?.hits ?? []).map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className="reader-search-hit"
                      onClick={() => onJumpHit(hit)}
                    >
                      <span className="reader-search-hit-label font-mono">{hit.label}</span>
                      <span className="reader-search-hit-excerpt">{hit.excerpt}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : outline.length > 0 ? (
            <nav aria-label="Book contents">
              <ul className="reader-outline">
                {outline.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={cn(
                        "reader-outline-item",
                        item.page !== undefined && item.page === currentPage && "is-current",
                      )}
                      style={{ paddingLeft: 8 + item.depth * 24 }}
                      onClick={() => onJumpOutline(item)}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.page ? (
                        <span className="reader-outline-page font-mono">p. {item.page}</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          ) : book.format === "pdf" ? (
            <div className="reader-panel-empty">
              <p className="reader-panel-empty-title">No document outline</p>
              <p className="reader-panel-empty-body">
                This PDF doesn’t include an outline. Use Pages to jump to any page.
              </p>
            </div>
          ) : (
            <div className="reader-panel-empty">
              <p className="reader-panel-empty-title">No chapter list</p>
              <p className="reader-panel-empty-body">
                This book doesn’t include a table of contents. Search still works.
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

const CONTENTS_TABS: Array<{ id: ContentsView; label: string; icon: typeof List }> = [
  { id: "outline", label: "Outline", icon: List },
  { id: "pages", label: "Pages", icon: LayoutGrid },
];

function ContentsTabs({
  view,
  onViewChange,
}: {
  view: ContentsView;
  onViewChange: (view: ContentsView) => void;
}) {
  return (
    <div className="contents-tabs" role="tablist" aria-label="Contents view">
      {CONTENTS_TABS.map(({ id, label, icon: Icon }, index) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`contents-tab-${id}`}
          aria-controls={`contents-panel-${id}`}
          aria-selected={view === id}
          tabIndex={view === id ? 0 : -1}
          className="contents-tab"
          onClick={() => onViewChange(id)}
          onKeyDown={(event) => {
            const last = CONTENTS_TABS.length - 1;
            const next =
              event.key === "ArrowRight"
                ? (index + 1) % CONTENTS_TABS.length
                : event.key === "ArrowLeft"
                  ? (index + last) % CONTENTS_TABS.length
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? last
                      : null;
            if (next === null) {
              return;
            }
            event.preventDefault();
            onViewChange(CONTENTS_TABS[next].id);
            document.getElementById(`contents-tab-${CONTENTS_TABS[next].id}`)?.focus();
          }}
        >
          <Icon aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Selection toolbar                                                   */
/* ------------------------------------------------------------------ */

const TOOLBAR_WIDTH = 330;
const TOOLBAR_HEIGHT = 44;

function SelectionToolbar({
  anchor,
  text,
  busy,
  onHighlight,
  onNote,
  onDismiss,
}: {
  anchor: { top: number; left: number; width: number; height: number };
  text: string;
  busy: boolean;
  onHighlight: (color: HighlightColor) => void;
  onNote: () => void;
  onDismiss: () => void;
}) {
  const viewportWidth = typeof window === "undefined" ? 1024 : window.innerWidth;
  const viewportHeight = typeof window === "undefined" ? 768 : window.innerHeight;
  const center = anchor.left + anchor.width / 2;
  const left = Math.max(
    10,
    Math.min(viewportWidth - TOOLBAR_WIDTH - 10, center - TOOLBAR_WIDTH / 2),
  );
  const above = anchor.top - TOOLBAR_HEIGHT - 10;
  const top =
    above >= 8
      ? above
      : Math.min(viewportHeight - TOOLBAR_HEIGHT - 12, anchor.top + anchor.height + 10);
  const style: CSSProperties = { top, left, width: TOOLBAR_WIDTH };

  return (
    <div
      className="reader-selection-toolbar"
      style={style}
      role="toolbar"
      onMouseDown={(event) => event.preventDefault()}
      aria-label="Text selection actions"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-selection-action"
        onClick={() => onHighlight("yellow")}
        disabled={busy}
      >
        <Highlighter />
        {busy ? "Saving…" : "Highlight"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-selection-action"
        onClick={onNote}
        disabled={busy}
      >
        <StickyNote />
        Note
      </Button>
      <span className="reader-selection-divider" aria-hidden="true" />
      <div className="reader-selection-colors" role="group" aria-label="Highlight color">
        {HIGHLIGHT_ORDER.map((color) => (
          <button
            key={color}
            type="button"
            className="reader-selection-color"
            aria-label={`Highlight in ${HIGHLIGHT_LABEL[color].toLowerCase()}`}
            title={HIGHLIGHT_LABEL[color]}
            disabled={busy}
            onClick={() => onHighlight(color)}
          >
            <span style={{ backgroundColor: HIGHLIGHT_DOT[color] }} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="reader-selection-dismiss"
        aria-label="Dismiss selection actions"
        onClick={onDismiss}
      >
        <X />
      </button>
      <span className="sr-only">Selected text: {text.slice(0, 160)}</span>
    </div>
  );
}
