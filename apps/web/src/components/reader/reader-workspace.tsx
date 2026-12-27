"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Minimize } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAnnotationActions } from "@/hooks/use-annotation-actions";
import { useAnnotations, usePendingDeleteFlush } from "@/hooks/use-annotations";
import { useHighlightTarget } from "@/hooks/use-highlight-target";
import { useNoteEditor } from "@/hooks/use-note-editor";
import type { OpenedBook } from "@/hooks/use-open-book";
import type { ReadingIntent, useProgressSaver } from "@/hooks/use-progress-saver";
import { useReaderDisplay } from "@/hooks/use-reader-display";
import { useReaderFullscreen } from "@/hooks/use-reader-fullscreen";
import { useReturnPoint } from "@/hooks/use-return-point";
import { useReaderShortcuts } from "@/hooks/use-reader-shortcuts";
import { useReadingSession } from "@/hooks/use-reading-session";
import { useSyncPoll } from "@/hooks/use-sync-poll";
import type { Highlight, HighlightColor } from "@/lib/api";
import type { PdfHighlightRect } from "@/lib/highlight-colors";
import {
  formatPlaceLabel,
  isPdfPosition,
  isPositionBehind,
  positionFromUnknown,
} from "@/lib/progress";
import type { EpubPosition, ProgressPosition } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { AnnotationsPanel } from "./annotations-panel";
import type { AnnotationsTab } from "./annotations-panel";
import type { EpubSelection } from "./epub-reader";
import { LogReadingDialog } from "./log-reading-dialog";
import { effectivePageLayout, SPREAD_MIN_WIDTH } from "./page-layout";
import { errorText } from "./reader-api";
import { ReaderBottomBar } from "./reader-bottom-bar";
import { ReaderContents } from "./reader-contents";
import type { ContentsView } from "./reader-contents";
import { PDF_ZOOM_MAX, PDF_ZOOM_MIN } from "./reader-contract";
import type {
  PdfBookSelection,
  ReaderApi,
  ReaderOutlineItem,
  ReaderSelection,
  ReaderSelectionAnchor,
} from "./reader-contract";
import { EpubDisplayControls, PdfDisplayControls } from "./reader-display-panel";
import type { PageDirection } from "./reader-keys";
import { ReaderLoadingSkeleton } from "./reader-loading-skeleton";
import { readNoteDraft } from "./reader-note-drafts";
import { ReaderNoteDialog } from "./reader-note-dialog";
import { ReaderNotices } from "./reader-notices";
import { pendingDeletes } from "./reader-pending-deletes";
import type { ReaderPlaceStore } from "./reader-place-store";
import { HighlightToolbar, SelectionToolbar } from "./reader-selection-toolbar";
import { ReaderReturnButton } from "./reader-return-button";
import { lastHighlightColor, rememberHighlightColor } from "./reader-shortcuts";
import { ReaderShortcutsDialog } from "./reader-shortcuts-dialog";
import { ReaderToolsMenu } from "./reader-tools-menu";
import { ReaderTopbar } from "./reader-topbar";
import { ReaderUndoBar } from "./reader-undo-bar";
import { ReaderViewControls } from "./reader-view-controls";

type PdfHighlightView = Highlight & {
  position: { page: number; rects?: Array<PdfHighlightRect> };
};
type EpubHighlightView = Highlight & { position: { cfi: string; spineIndex?: number } };
type AuxPanel = "contents" | "annotations";

function positionField(item: { position: unknown }, field: "page" | "cfi"): unknown {
  return item.position && typeof item.position === "object"
    ? (item.position as Record<string, unknown>)[field]
    : undefined;
}
const isPdfHighlight = (h: Highlight): h is PdfHighlightView =>
  typeof positionField(h, "page") === "number";
const isEpubHighlight = (h: Highlight): h is EpubHighlightView =>
  typeof positionField(h, "cfi") === "string";

/** Engines report "no selection" just after the tap that opened the highlight editor. */
const ACTIVATE_GRACE_MS = 400;

function useIsWide(): boolean {
  const [isWide, setIsWide] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return isWide;
}

/**
 * The open book with its controls. The live place is not state here: moving through the book
 * must not re-render this component (see ReaderPlaceStore).
 */
export function ReaderWorkspace({
  opened,
  saver,
  place,
  onError,
}: {
  opened: OpenedBook;
  saver: ReturnType<typeof useProgressSaver>;
  place: ReaderPlaceStore;
  onError: (message: string) => void;
}) {
  const { book, bytes, engine, start, preferences } = opened;
  const bookId = book.id;
  const { queue, intent, intentRef, setIntent } = saver;
  const isPdf = engine.format === "pdf";
  const pdfEngine = engine.format === "pdf" ? engine : null;

  const [ready, setReady] = useState(false);
  const isWide = useIsWide();

  // ---------- book details reported by the engine ----------
  const [outline, setOutline] = useState<Array<ReaderOutlineItem>>([]);
  const [spineLabels, setSpineLabels] = useState<Record<number, string>>({});
  const [direction, setDirection] = useState<PageDirection>("ltr");
  const [pageCount, setPageCount] = useState(0);
  const [pageHasText, setPageHasText] = useState(true);
  /** The reader's open pdf.js document, reused for Contents thumbnails (D085). */
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const readerApiRef = useRef<ReaderApi | null>(null);

  useEffect(() => {
    if (pdfDoc && pdfEngine) {
      return () => pdfEngine.releasePdfThumbnails(pdfDoc);
    }
  }, [pdfDoc, pdfEngine]);

  // ---------- display settings ----------
  const settings = useReaderDisplay(bookId, preferences);
  const { display, pdf, updateDisplay, updatePdf, onZoomChange } = settings;
  const [stageWidth, setStageWidth] = useState(0);
  const stageRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    const update = () => setStageWidth(stage.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const mode = isPdf ? pdf.mode : display.layout;
  const chosenLayout = isPdf ? pdf.pageLayout : display.pageLayout;
  const canSpread = stageWidth >= SPREAD_MIN_WIDTH;
  const pageLayout = effectivePageLayout(chosenLayout, mode, stageWidth);
  const readerDark = isPdf ? pdf.darkRender : display.theme === "dark";
  const readerTheme = readerDark ? "dark" : "light";

  function toggleReaderDark() {
    if (isPdf) {
      updatePdf({ darkRender: !pdf.darkRender });
    } else {
      updateDisplay({ ...display, theme: readerDark ? "light" : "dark" });
    }
  }

  // ---------- panels ----------
  const [panel, setPanel] = useState<AuxPanel | null>(() =>
    readNoteDraft(bookId)?.kind === "edit" ? "annotations" : null,
  );
  const [annotationsTab, setAnnotationsTab] = useState<AnnotationsTab>("notes");
  const [contentsView, setContentsView] = useState<ContentsView | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [logPlace, setLogPlace] = useState<ProgressPosition | null>(null);
  const panelTrigger = useRef<HTMLElement | null>(null);

  const [selection, setSelection] = useState<ReaderSelection | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<{
    id: string;
    anchor: ReaderSelectionAnchor;
  } | null>(null);
  const activatedAt = useRef(0);

  const openPanel = useCallback((next: AuxPanel) => {
    setMenuOpen(false);
    setToolsOpen(false);
    setDisplayOpen(false);
    setActiveHighlight(null);
    setPanel(next);
  }, []);

  const closePanel = useCallback(() => {
    setPanel(null);
    setSelection(null);
    const trigger = panelTrigger.current;
    if (trigger && document.contains(trigger)) {
      trigger.focus();
    }
    panelTrigger.current = null;
  }, []);

  function openAnnotations(tab: AnnotationsTab) {
    setAnnotationsTab(tab);
    openPanel("annotations");
  }

  function openLog() {
    setMenuOpen(false);
    setLogPlace(place.get().position);
    setLogOpen(true);
  }

  // ---------- progress ----------
  /** Where to return when leaving Skim (D102). */
  const skimReturn = useRef<ProgressPosition | null>(null);
  const [jumpTo, setJumpTo] = useState<{ position: ProgressPosition; token: number } | null>(null);

  /** The way back after a big jump; auto-save is paused while it is offered (D126). */
  const returnPoint = useReturnPoint(queue, place, {
    reading: intent === "read",
    outline,
    pageLayout,
    paged: mode === "pages",
  });

  const onPosition = useCallback(
    (position: ProgressPosition) => {
      const reading = intentRef.current === "read";
      const counts = returnPoint.arrive(position);
      place.moveTo(position, reading && counts);
      queue.schedule(position, reading); // does nothing while paused
    },
    [intentRef, place, queue, returnPoint],
  );

  const showPosition = useCallback(
    (position: ProgressPosition) => {
      place.set({ position });
      setJumpTo({ position, token: Date.now() });
    },
    [place],
  );
  /** Move to a new reading place (another device, a log, leaving Skim). */
  const jumpToPosition = useCallback(
    (position: ProgressPosition) => {
      returnPoint.clear();
      showPosition(position);
    },
    [returnPoint, showPosition],
  );
  /** Look at a bookmark, highlight or note; the way back stays on offer. */
  const lookAt = useCallback(
    (position: ProgressPosition) => {
      returnPoint.leaveFor(position);
      showPosition(position);
    },
    [returnPoint, showPosition],
  );

  async function saveProgress() {
    const { position } = place.get();
    if (!position) {
      return;
    }
    setMenuOpen(false);
    returnPoint.clear();
    try {
      const saved = await queue.saveNow(position);
      if (!saved) {
        return;
      }
      // Continue-here and furthest both follow an explicit Save (D108).
      place.set({ furthest: saved.furthestPosition });
      if (intentRef.current === "skim") {
        skimReturn.current = position;
      }
      toast.success("Continue point saved here");
    } catch (error) {
      toast.error(errorText(error, "Couldn't save progress."));
    }
  }

  function changeIntent(next: ReadingIntent) {
    if (next === intent) {
      return;
    }
    setIntent(next);
    if (next === "skim") {
      // Skim takes over the way back: leaving it returns to where reading stopped.
      skimReturn.current = returnPoint.clear() ?? place.get().position;
      return;
    }
    const back = skimReturn.current;
    skimReturn.current = null;
    if (back) {
      jumpToPosition(back);
      // Restore continue-here to the pre-skim point; the furthest mark stays.
      void queue.saveNow(back, { preserveFurthest: true }).catch(() => {
        /* The save status offers Try again. */
      });
    }
  }

  // ---------- annotations ----------
  const annotations = useAnnotations(bookId);
  usePendingDeleteFlush();
  // Opening a passage from Home or Highlights is a look, not a move: the way back stays on offer (D126).
  useHighlightTarget(ready, annotations, lookAt);
  const { highlights, bookmarks, notes, invalidate } = annotations;
  const { busy, addBookmark, addHighlight, changeColor } = useAnnotationActions(bookId, invalidate);

  const noteEditor = useNoteEditor(bookId, () => {
    readerApiRef.current?.clearSelection?.();
    void invalidate();
    openAnnotations("notes");
  });

  function addNoteHere() {
    setMenuOpen(false);
    setToolsOpen(false);
    noteEditor.open({ kind: "location", position: place.get().position });
  }

  function addHighlightNote(highlight: Highlight) {
    const position = positionFromUnknown(highlight.position) ?? place.get().position;
    if (position) {
      setActiveHighlight(null);
      noteEditor.open({
        kind: "highlight",
        text: highlight.textSnapshot,
        position,
        highlightId: highlight.id,
      });
    }
  }

  function bookmarkHere() {
    const { position } = place.get();
    setMenuOpen(false);
    if (position) {
      void addBookmark(position, formatPlaceLabel(position, spineLabels));
    }
  }

  async function saveHighlight(color: HighlightColor) {
    rememberHighlightColor(color);
    if (selection && (await addHighlight(selection, color))) {
      readerApiRef.current?.clearSelection?.();
      setSelection(null);
    }
  }

  function noteOnSelection(picked: ReaderSelection) {
    setSelection(null);
    noteEditor.open({
      kind: "passage",
      text: picked.text,
      position:
        picked.format === "pdf"
          ? { page: picked.page }
          : { spineIndex: picked.spineIndex, charOffset: 0, cfi: picked.cfiRange },
      selection: picked,
    });
  }

  function changeHighlightColor(id: string, color: HighlightColor) {
    rememberHighlightColor(color);
    void changeColor(id, color);
  }

  const showSelection = useCallback((picked: ReaderSelection | null) => {
    setSelection(picked);
    if (picked || Date.now() - activatedAt.current > ACTIVATE_GRACE_MS) {
      setActiveHighlight(null);
    }
  }, []);
  const onEpubSelection = useCallback(
    (picked: EpubSelection | null) => showSelection(picked ? { format: "epub", ...picked } : null),
    [showSelection],
  );
  const onPdfSelection = useCallback(
    (picked: PdfBookSelection | null) =>
      showSelection(picked?.text ? { format: "pdf", ...picked } : null),
    [showSelection],
  );
  const onHighlightActivate = useCallback((id: string, anchor: ReaderSelectionAnchor) => {
    activatedAt.current = Date.now();
    setSelection(null);
    setActiveHighlight({ id, anchor });
  }, []);

  // The highlight editor belongs to a spot on screen, so moving through the book closes it.
  useEffect(() => {
    if (activeHighlight) {
      return place.subscribe(() => setActiveHighlight(null));
    }
  }, [activeHighlight, place]);

  const openHighlight = activeHighlight
    ? highlights.find((highlight) => highlight.id === activeHighlight.id)
    : undefined;
  const pdfHighlights = useMemo(() => highlights.filter(isPdfHighlight), [highlights]);
  const epubHighlights = useMemo(() => highlights.filter(isEpubHighlight), [highlights]);
  const bookmarkedPages = useMemo(
    () =>
      new Set(
        bookmarks
          .map((bookmark) => positionField(bookmark, "page"))
          .filter((page): page is number => typeof page === "number"),
      ),
    [bookmarks],
  );

  // ---------- background work ----------
  useReadingSession(bookId, ready);

  const getLive = useCallback(() => place.get().position, [place]);
  const { banner, dismissBanner, offer } = useSyncPoll({
    bookId,
    enabled: true,
    queue,
    getLive,
    onAnnotations: annotations.merge,
  });
  useEffect(
    () => queue.listenForMoves((progress) => offer(progress.currentPosition)),
    [offer, queue],
  );

  // D127: the same actions as the buttons, from the keyboard.
  const shortcuts = useReaderShortcuts({
    ready,
    highlight: selection ? () => void saveHighlight(lastHighlightColor()) : null,
    note: selection
      ? () => noteOnSelection(selection)
      : openHighlight
        ? () => addHighlightNote(openHighlight)
        : null,
    bookmark: bookmarkHere,
    openSearch: () => {
      panelTrigger.current = stageRef.current;
      openPanel("contents");
    },
  });
  const fullscreen = useReaderFullscreen(
    Boolean(panel || noteEditor.draft || selection || openHighlight) ||
      displayOpen ||
      menuOpen ||
      toolsOpen ||
      logOpen ||
      shortcuts.listOpen,
  );

  /** Keys pressed inside an EPUB chapter reach us only through this. */
  const onReaderKey = (event: KeyboardEvent) => {
    fullscreen.onKey(event);
    shortcuts.onKey(event);
  };
  const showShortcuts = (returnFocusTo: HTMLElement | null) => {
    setDisplayOpen(false);
    shortcuts.openList(returnFocusTo);
  };

  // Escape closes the top-most overlay, innermost first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      if (selection || openHighlight) {
        setSelection(null);
        setActiveHighlight(null);
        event.preventDefault();
      } else if (panel && isWide && !noteEditor.draft && !displayOpen && !menuOpen) {
        closePanel();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selection, openHighlight, panel, closePanel, isWide, noteEditor.draft, displayOpen, menuOpen]);

  // ---------- engine props that must keep their identity ----------
  const onReady = useCallback(() => setReady(true), []);
  const onChapterLabel = useCallback(
    (chapterLabel: string | null) => place.set({ chapterLabel }),
    [place],
  );
  const onEpubOutline = useCallback(
    (items: Array<ReaderOutlineItem>, labels: Record<number, string>) => {
      setOutline(items);
      setSpineLabels(labels);
    },
    [],
  );
  const pdfJump = useMemo(
    () =>
      jumpTo && isPdfPosition(jumpTo.position)
        ? { page: jumpTo.position.page, token: jumpTo.token }
        : null,
    [jumpTo],
  );
  const epubJump = useMemo(
    () =>
      jumpTo && !isPdfPosition(jumpTo.position)
        ? { position: jumpTo.position, token: jumpTo.token }
        : null,
    [jumpTo],
  );

  const setManualZoom = (zoom: number) =>
    updatePdf({ fit: "custom", zoom: Math.min(PDF_ZOOM_MAX, Math.max(PDF_ZOOM_MIN, zoom)) });

  // Printed page numbers (e.g. "176" on PDF page 195), when the PDF has them.
  const [labelled, setLabelled] = useState<{
    doc: PDFDocumentProxy;
    labels: Array<string> | null;
  } | null>(null);
  const pageLabels = labelled && labelled.doc === pdfDoc ? labelled.labels : null;
  useEffect(() => {
    let live = true;
    pdfDoc
      ?.getPageLabels()
      .then((labels) => {
        if (live) {
          setLabelled({ doc: pdfDoc, labels });
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [pdfDoc]);

  const displayControls = isPdf ? (
    <PdfDisplayControls
      place={place}
      pageCount={pageCount}
      onGoToPage={(page) => readerApiRef.current?.goToPage?.(page)}
      zoom={pdf.zoom}
      onZoomChange={setManualZoom}
      fit={pdf.fit}
      onFitChange={(fit) => updatePdf({ fit })}
      mode={pdf.mode}
      pageLayout={pdf.pageLayout}
      canSpread={canSpread}
      darkRender={pdf.darkRender}
      onDarkRenderChange={(darkRender) => updatePdf({ darkRender })}
      onShowShortcuts={showShortcuts}
    />
  ) : (
    <EpubDisplayControls
      display={display}
      onChange={updateDisplay}
      onShowShortcuts={showShortcuts}
    />
  );

  const viewLabel = mode === "scroll" ? "Scroll" : pageLayout === "double" ? "2 pages" : "Pages";

  return (
    <div
      className={cn(
        "reader-shell",
        fullscreen.hidden && "chrome-hidden",
        fullscreen.active && "is-fullscreen",
        fullscreen.active && !panel && "reader-immersive",
        (selection || openHighlight) && "has-selection",
      )}
      data-reader-theme={readerTheme}
      onPointerMove={fullscreen.reveal}
      onPointerDown={fullscreen.reveal}
      onFocus={fullscreen.reveal}
      onBlur={fullscreen.reveal}
    >
      <ReaderTopbar
        book={book}
        place={place}
        queue={queue}
        ready={ready}
        readerDark={readerDark}
        onToggleDark={toggleReaderDark}
        intent={intent}
        onIntentChange={changeIntent}
        panel={panel}
        onTogglePanel={(next, trigger) => {
          panelTrigger.current = trigger;
          if (panel === next) {
            closePanel();
          } else {
            openPanel(next);
          }
        }}
        onOpenAnnotations={openAnnotations}
        annotationCount={highlights.length + bookmarks.length + notes.length}
        displayOpen={displayOpen && isWide}
        onDisplayOpenChange={setDisplayOpen}
        displayControls={displayControls}
        menuOpen={menuOpen}
        onMenuOpenChange={setMenuOpen}
        spineLabels={spineLabels}
        bookmarkBusy={busy === "bookmark"}
        onBookmark={bookmarkHere}
        onAddNote={addNoteHere}
        onSave={() => void saveProgress()}
        onLog={openLog}
      />

      <ReaderNotices
        book={book}
        place={place}
        queue={queue}
        displayError={settings.error}
        onRetryDisplay={settings.retry}
        banner={banner}
        onMoveThere={({ position, label }) => {
          jumpToPosition(position);
          dismissBanner();
          toast.success(`Moved to ${label}`);
        }}
        onDismissBanner={dismissBanner}
        noText={isPdf && !pageHasText}
      />

      <div className="reader-workspace">
        <ReaderContents
          open={panel === "contents"}
          docked={isWide}
          onClose={closePanel}
          readerTheme={readerTheme}
          book={book}
          engine={pdfEngine}
          outline={outline}
          pageCount={pageCount}
          pageLayout={pageLayout}
          place={place}
          pdfDoc={pdfDoc}
          pageLabels={pageLabels}
          ready={ready}
          view={contentsView}
          onViewChange={setContentsView}
          readerApi={readerApiRef}
          onJumped={() => {
            if (!isWide) {
              closePanel();
            }
          }}
        />

        <main className="reader-stage" id="reading-stage" tabIndex={-1} ref={stageRef}>
          <div className="reader-surface">
            {engine.format === "pdf" ? (
              <engine.PdfReader
                data={bytes}
                initialPage={start && isPdfPosition(start) ? start.page : 1}
                highlights={pdfHighlights}
                bookmarkedPages={bookmarkedPages}
                onPosition={onPosition}
                jumpTo={pdfJump}
                onJump={returnPoint.leaveFor}
                mode={pdf.mode}
                pageLayout={pageLayout}
                zoom={pdf.zoom}
                onZoomChange={onZoomChange}
                onPinchZoom={setManualZoom}
                fit={pdf.fit}
                darkRender={pdf.darkRender}
                onPageCount={setPageCount}
                onDocument={setPdfDoc}
                onOutline={setOutline}
                onTextAvailable={setPageHasText}
                onSelectionChange={onPdfSelection}
                onHighlightActivate={onHighlightActivate}
                onReaderInteraction={fullscreen.reveal}
                onReady={onReady}
                onError={onError}
                apiRef={readerApiRef}
              />
            ) : (
              <engine.EpubReader
                data={bytes}
                initial={start && !isPdfPosition(start) ? (start as EpubPosition) : null}
                display={display}
                pageLayout={pageLayout}
                onReaderInteraction={fullscreen.reveal}
                onReaderKey={onReaderKey}
                spineCharCounts={book.spineCharCounts}
                highlights={epubHighlights}
                onPosition={onPosition}
                onChapterLabel={onChapterLabel}
                onOutline={onEpubOutline}
                onSelectionChange={onEpubSelection}
                onHighlightActivate={onHighlightActivate}
                onDirection={setDirection}
                onReady={onReady}
                onError={onError}
                jumpTo={epubJump}
                onJumpStart={returnPoint.startJump}
                onJumpEnd={returnPoint.endJump}
                apiRef={readerApiRef}
              />
            )}
          </div>

          {ready ? null : (
            <div className="reader-restoring reader-restoring-skeleton">
              <ReaderLoadingSkeleton
                title="Restoring your place…"
                detail={
                  start
                    ? `Picking up where you stopped: ${formatPlaceLabel(start)}.`
                    : "Opening at the beginning."
                }
              />
            </div>
          )}

          {selection ? (
            <SelectionToolbar
              anchor={selection.anchor}
              text={selection.text}
              busy={busy === "highlight"}
              onHighlight={(color) => void saveHighlight(color)}
              onNote={() => noteOnSelection(selection)}
              onDismiss={() => {
                readerApiRef.current?.clearSelection?.();
                setSelection(null);
              }}
            />
          ) : activeHighlight && openHighlight ? (
            <HighlightToolbar
              anchor={activeHighlight.anchor}
              highlight={openHighlight}
              busy={busy === "highlight"}
              onColor={(color) => changeHighlightColor(openHighlight.id, color)}
              onNote={() => addHighlightNote(openHighlight)}
              onDelete={() => {
                setActiveHighlight(null);
                pendingDeletes.add({ bookId, kind: "highlights", id: openHighlight.id });
              }}
              onDismiss={() => setActiveHighlight(null)}
            />
          ) : null}

          {panel === "annotations" ? null : <ReaderUndoBar className="reader-undo-slot" />}

          <ReaderReturnButton
            book={book}
            place={place}
            spineLabels={spineLabels}
            point={returnPoint}
            onBack={showPosition}
            onStay={onPosition}
          />

          <ReaderToolsMenu
            open={toolsOpen}
            onOpenChange={setToolsOpen}
            ready={ready}
            readerDark={readerDark}
            intent={intent}
            bookmarkBusy={busy === "bookmark"}
            onContents={() => openPanel("contents")}
            onAnnotations={() => openPanel("annotations")}
            onDisplay={() => setDisplayOpen(true)}
            onToggleDark={toggleReaderDark}
            onAddNote={addNoteHere}
            onBookmark={bookmarkHere}
            onIntentChange={changeIntent}
            onLog={openLog}
          />
        </main>

        <AnnotationsPanel
          mode={isWide ? "docked" : "sheet"}
          readerTheme={readerTheme}
          bookId={bookId}
          open={panel === "annotations"}
          onOpenChange={(open) => !open && closePanel()}
          tab={annotationsTab}
          onTabChange={setAnnotationsTab}
          onJump={lookAt}
          spineLabels={spineLabels}
          place={place}
          onAddNote={addNoteHere}
          onAddHighlightNote={addHighlightNote}
          onAddBookmark={bookmarkHere}
        />
      </div>

      <ReaderBottomBar
        book={book}
        place={place}
        queue={queue}
        ready={ready}
        viewControls={
          <ReaderViewControls
            mode={mode}
            onModeChange={(next) =>
              isPdf ? updatePdf({ mode: next }) : updateDisplay({ ...display, layout: next })
            }
            pageLayout={chosenLayout}
            onPageLayoutChange={(next) =>
              isPdf
                ? updatePdf({ pageLayout: next })
                : updateDisplay({ ...display, pageLayout: next })
            }
            canSpread={canSpread}
            fullscreen={fullscreen.active}
            fullscreenBusy={fullscreen.busy}
            onFullscreen={() => void fullscreen.toggle()}
            zoom={
              isPdf
                ? { percent: Math.round(pdf.zoom * 100), onOpen: () => setDisplayOpen(true) }
                : undefined
            }
          />
        }
        modeLabel={
          isPdf
            ? `${viewLabel} · ${Math.round(pdf.zoom * 100)}%`
            : `${intent === "skim" ? "Skim" : "Read"} · ${viewLabel}`
        }
        pageCount={pageCount}
        pageLabels={pageLabels}
        pageLayout={pageLayout}
        turnsChapters={!isPdf && mode === "scroll"}
        direction={direction}
        onTurn={(turn) => readerApiRef.current?.[turn]?.()}
        bookmarkBusy={busy === "bookmark"}
        onBookmark={bookmarkHere}
      />

      {fullscreen.active ? (
        // Taps inside the book may never reach us (Safari), so touch screens always get a way out.
        <button
          type="button"
          className="reader-leave-fullscreen"
          aria-label="Leave fullscreen"
          onPointerDown={(event) => event.stopPropagation()}
          // Taking focus would bring the controls back and cover this button mid-tap.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void fullscreen.toggle()}
        >
          <Minimize aria-hidden="true" />
        </button>
      ) : null}

      {isWide ? null : (
        // A low sheet over a clear overlay: the page above it shows each change as it happens.
        <Sheet open={displayOpen} onOpenChange={setDisplayOpen}>
          <SheetContent
            side="bottom"
            overlayClassName="bg-transparent"
            className="reader-sheet reader-display-dialog reader-display-sheet gap-0"
            data-reader-theme={readerTheme}
          >
            <SheetHeader className="reader-panel-head">
              <SheetTitle className="font-sans text-[15px] font-semibold text-r5-fg">
                Display
              </SheetTitle>
              <SheetDescription className="text-r5-fg-muted text-[12.5px]">
                {isPdf ? "Zoom and fit for this book" : "Text and page settings for this book"}
              </SheetDescription>
            </SheetHeader>
            <div className="reader-display-sheet-body">{displayControls}</div>
          </SheetContent>
        </Sheet>
      )}

      <LogReadingDialog
        book={book}
        open={logOpen}
        onOpenChange={setLogOpen}
        currentPosition={logPlace}
        readerTheme={readerTheme}
        beforeLog={() => queue.flush()}
        onLogged={({ progress, movedCurrent }, { moveCurrentBack }) => {
          const live = place.get().position;
          // If the flush failed, the server compared against an older save and may have
          // "moved forward" to a place behind this screen. Never follow that unasked (D091).
          const unaskedMoveBack =
            movedCurrent &&
            !moveCurrentBack &&
            live !== null &&
            isPositionBehind(progress.currentPosition, live);
          if (movedCurrent && !unaskedMoveBack) {
            // The log moved the continue point: show it and drop stale auto-saves (D091).
            queue.adopt(progress);
            jumpToPosition(progress.currentPosition);
            return;
          }
          queue.noteServer(progress);
          if (unaskedMoveBack) {
            queue.schedule(live, intentRef.current === "read");
          }
        }}
      />

      <ReaderShortcutsDialog
        open={shortcuts.listOpen}
        onOpenChange={shortcuts.setListOpen}
        onCloseAutoFocus={shortcuts.onListCloseAutoFocus}
        readerTheme={readerTheme}
      />

      <ReaderNoteDialog
        bookId={bookId}
        notes={noteEditor}
        spineLabels={spineLabels}
        readerTheme={readerTheme}
      />
    </div>
  );
}
