"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  Highlighter,
  List,
  MoreHorizontal,
  NotebookPen,
  Save,
  ScanSearch,
  StickyNote,
} from "lucide-react";
import { toast } from "sonner";
import { AnnotationsPanel } from '@/components/reader/annotations-panel';
import type { AnnotationsTab } from '@/components/reader/annotations-panel';
import { EpubReader } from "@/components/reader/epub-reader";
import { LogReadingDialog } from "@/components/reader/log-reading-dialog";
import { PdfReader } from "@/components/reader/pdf-reader";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useProgressSaver } from '@/hooks/use-progress-saver';
import type { ReadingIntent } from '@/hooks/use-progress-saver';
import { useReadingSession } from "@/hooks/use-reading-session";
import { useSyncPoll } from "@/hooks/use-sync-poll";
import { api } from '@/lib/api';
import type { Book, Bookmark, Highlight } from '@/lib/api';
import { downloadBookFile } from "@/lib/download-book";
import type { PdfHighlightRect } from '@/lib/highlight-colors';
import { newIdempotencyKey } from "@/lib/idempotency";
import { formatPlaceLabel, formatProgressLabel, isPdfPosition, percentFromPosition } from '@/lib/progress';
import type { EpubPosition, ProgressPayload, ProgressPosition, SaveStatus } from '@/lib/progress';
import { cn } from "@/lib/utils";

type ReaderBook = Book & { spineCharCounts?: Array<number> };

type SelectionPosition =
  | { page: number; rects: Array<PdfHighlightRect> }
  | { cfi: string; spineIndex: number };

type TextSelection = { text: string; position: SelectionPosition };

type PdfHighlightView = Highlight & {
  position: { page: number; rects?: Array<PdfHighlightRect> };
};
type EpubHighlightView = Highlight & {
  position: { cfi: string; spineIndex?: number };
};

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

export function ReaderShell({ bookId }: { bookId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [book, setBook] = useState<ReaderBook | null>(null);
  const [bytes, setBytes] = useState<ArrayBuffer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState(0);
  const [initialProgress, setInitialProgress] = useState<ProgressPayload | null>(null);
  const [livePosition, setLivePosition] = useState<ProgressPosition | null>(null);
  const [highlights, setHighlights] = useState<Array<Highlight>>([]);
  const [bookmarks, setBookmarks] = useState<Array<Bookmark>>([]);
  const [tocOpen, setTocOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [annotationsOpen, setAnnotationsOpen] = useState(false);
  const [annotationsTab, setAnnotationsTab] = useState<AnnotationsTab>("highlights");
  const [logOpen, setLogOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteBody, setNoteBody] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  /** Last text selection — no popup; user taps Highlight in the top bar */
  const [lastSelection, setLastSelection] = useState<TextSelection | null>(null);
  const [highlightSaving, setHighlightSaving] = useState(false);
  const [bookmarkSaving, setBookmarkSaving] = useState(false);
  /** Where to return when leaving Skim (D102). */
  const skimReturnRef = useRef<ProgressPosition | null>(null);
  const [jumpTo, setJumpTo] = useState<{ position: ProgressPosition; token: number } | null>(null);

  const { status, error, lastSaved, setLastSaved, scheduleAutoSave, saveNow, retry, intent, setIntent } =
    useProgressSaver(bookId);
  useReadingSession(bookId, Boolean(book && bytes));

  const mergeAnnotations = useCallback(
    (args: {
      highlightsUpsert: Array<Highlight>;
      highlightDeletedIds: Array<string>;
      bookmarksUpsert: Array<Bookmark>;
      bookmarkDeletedIds: Array<string>;
      notesUpsert: Array<unknown>;
      noteDeletedIds: Array<string>;
    }) => {
      if (args.highlightsUpsert.length || args.highlightDeletedIds.length) {
        setHighlights((prev) => {
          const map = new Map(prev.map((h) => [h.id, h]));
          for (const id of args.highlightDeletedIds) {map.delete(id);}
          for (const h of args.highlightsUpsert) {map.set(h.id, h);}
          return [...map.values()];
        });
      }
      if (args.bookmarksUpsert.length || args.bookmarkDeletedIds.length) {
        setBookmarks((prev) => {
          const map = new Map(prev.map((b) => [b.id, b]));
          for (const id of args.bookmarkDeletedIds) {map.delete(id);}
          for (const b of args.bookmarksUpsert) {map.set(b.id, b);}
          return [...map.values()];
        });
      }
      if (args.notesUpsert.length || args.noteDeletedIds.length) {
        void queryClient.invalidateQueries({ queryKey: ["annotations", bookId] });
      }
    },
    [bookId, queryClient],
  );

  const { banner, dismissBanner } = useSyncPoll({
    bookId: book && bytes ? bookId : null,
    livePosition,
    onAnnotations: mergeAnnotations,
  });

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
          // Restore continue-here to the pre-skim Read point (does not raise furthest)
          void saveNow(back);
        }
        return;
      }
      setIntent(next);
    },
    [intent, livePosition, saveNow, setIntent],
  );

  const refreshAnnotations = useCallback(async () => {
    const [{ highlights: hl }, { bookmarks: bm }] = await Promise.all([
      api<{ highlights: Array<Highlight> }>(`/books/${bookId}/highlights`),
      api<{ bookmarks: Array<Bookmark> }>(`/books/${bookId}/bookmarks`),
    ]);
    setHighlights(hl);
    setBookmarks(bm);
    void queryClient.invalidateQueries({ queryKey: ["annotations", bookId] });
  }, [bookId, queryClient]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [{ book: meta }, { progress }] = await Promise.all([
          api<{ book: ReaderBook }>(`/books/${bookId}`),
          api<{ progress: ProgressPayload | null }>(`/books/${bookId}/progress`),
        ]);
        if (cancelled) {return;}
        setBook(meta);
        if (progress) {
          setInitialProgress(progress);
          setLastSaved(progress);
          setLivePosition(progress.currentPosition);
        }
        const file = await downloadBookFile(bookId, (loaded, total) => {
          if (cancelled) {return;}
          setDownloadPct(total && total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0);
        });
        if (cancelled) {return;}
        if (file.format !== meta.format) {
          setLoadError("This file doesn't match the book format in your library.");
          return;
        }
        setBytes(file.bytes);
        const [{ highlights: hl }, { bookmarks: bm }] = await Promise.all([
          api<{ highlights: Array<Highlight> }>(`/books/${bookId}/highlights`),
          api<{ bookmarks: Array<Bookmark> }>(`/books/${bookId}/bookmarks`),
        ]);
        if (!cancelled) {
          setHighlights(hl);
          setBookmarks(bm);
        }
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
      scheduleAutoSave(position);
    },
    [scheduleAutoSave],
  );

  async function handleSave() {
    try {
      await saveNow(livePosition ?? undefined);
      // If they Save while skimming, that becomes the new Read return point
      if (intent === "skim" && livePosition) {
        skimReturnRef.current = livePosition;
      }
      // Continue-here moves here (even backward). Library % stays at furthest (D050).
      toast.success("Continue point saved here");
      setMenuOpen(false);
    } catch {
      toast.error(error ?? "Couldn't save progress.");
    }
  }

  async function addBookmark() {
    if (!livePosition) {
      toast.error("Wait for the book to open, then try again.");
      return;
    }
    setBookmarkSaving(true);
    try {
      const place = formatPlaceLabel(livePosition);
      await api(`/books/${bookId}/bookmarks`, {
        method: "POST",
        body: { position: livePosition, label: null },
        idempotencyKey: newIdempotencyKey(),
      });
      await refreshAnnotations();
      setMenuOpen(false);
      setAnnotationsTab("bookmarks");
      setAnnotationsOpen(true);
      toast.success(`Bookmarked ${place}`);
    } catch (error_) {
      toast.error(error_ instanceof Error ? error_.message : "Couldn't add bookmark.");
    } finally {
      setBookmarkSaving(false);
    }
  }

  function openAnnotations(tab: AnnotationsTab = "highlights") {
    setAnnotationsTab(tab);
    setAnnotationsOpen(true);
    setMenuOpen(false);
  }

  function jumpToPosition(position: ProgressPosition) {
    setLivePosition(position);
    setJumpTo({ position, token: Date.now() });
  }

  async function saveNote() {
    if (!noteBody.trim() || !livePosition) {return;}
    setNoteSaving(true);
    try {
      await api(`/books/${bookId}/notes`, {
        method: "POST",
        body: { body: noteBody.trim(), position: livePosition },
        idempotencyKey: newIdempotencyKey(),
      });
      toast.success("Note saved");
      setNoteBody("");
      setNoteOpen(false);
    } catch (error_) {
      toast.error(error_ instanceof Error ? error_.message : "Couldn't save note.");
    } finally {
      setNoteSaving(false);
    }
  }

  async function highlightSelection() {
    if (!lastSelection) {
      toast.message("Select text in the book, then tap Highlight.");
      return;
    }
    setHighlightSaving(true);
    try {
      await api(`/books/${bookId}/highlights`, {
        method: "POST",
        body: {
          textSnapshot: lastSelection.text.slice(0, 2000),
          position: lastSelection.position,
          color: "yellow",
        },
        idempotencyKey: newIdempotencyKey(),
      });
      toast.success("Highlight saved");
      setLastSelection(null);
      window.getSelection()?.removeAllRanges();
      await refreshAnnotations();
    } catch (error_) {
      toast.error(error_ instanceof Error ? error_.message : "Couldn't save highlight.");
    } finally {
      setHighlightSaving(false);
    }
  }

  // Reader chrome: % tracks the page you're on. Library cards still use furthest (D050).
  const percent = livePosition
    ? percentFromPosition({
        position: livePosition,
        totalPages: book?.totalPages ?? null,
        spineCharCounts: book?.spineCharCounts,
        totalChars: book?.totalChars,
      })
    : (lastSaved?.percentComplete ?? initialProgress?.percentComplete ?? 0);
  const label = book
    ? formatProgressLabel({
        format: book.format,
        position: livePosition,
        percentComplete: percent,
        totalPages: book.totalPages,
      })
    : "";

  if (loadError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6">
        <p className="text-center text-destructive">{loadError}</p>
        <Button asChild variant="outline">
          <Link href="/library">Back to library</Link>
        </Button>
      </div>
    );
  }

  if (!book || !bytes) {
    return (
      <div className="flex min-h-dvh flex-col">
        <ReaderTopBar title="Opening…" label="" status="idle" onBack={() => router.push("/library")} />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6">
          <p className="text-sm text-muted-foreground">Downloading book…</p>
          <Progress value={downloadPct} />
          <Skeleton className="mt-4 h-64 w-full" />
        </div>
      </div>
    );
  }

  const initialPage =
    initialProgress && isPdfPosition(initialProgress.currentPosition)
      ? initialProgress.currentPosition.page
      : 1;
  const initialEpub =
    initialProgress && !isPdfPosition(initialProgress.currentPosition)
      ? (initialProgress.currentPosition as EpubPosition)
      : null;

  return (
    <div className="flex h-dvh flex-col bg-background">
      <ReaderTopBar
        title={book.title}
        label={label}
        status={status}
        error={error}
        onRetry={retry}
        onBack={() => router.push("/library")}
        onSave={handleSave}
        onToc={book.format === "epub" ? () => setTocOpen((o) => !o) : undefined}
        tocOpen={tocOpen}
        onAnnotations={() => openAnnotations("highlights")}
        onHighlight={() => void highlightSelection()}
        highlightEnabled={Boolean(lastSelection)}
        highlightBusy={highlightSaving}
        onBookmark={() => void addBookmark()}
        bookmarkBusy={bookmarkSaving}
        onBookmarksList={() => openAnnotations("bookmarks")}
        intent={intent}
        onIntentChange={handleIntentChange}
      />

      {banner && banner.bookId === bookId ? (
        <div className="flex items-center justify-between gap-3 border-b bg-muted/60 px-3 py-2 text-sm">
          <p className="min-w-0 truncate">
            You reached {banner.label} on {banner.deviceLabel}
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setJumpTo({ position: banner.position, token: Date.now() });
                setLivePosition(banner.position);
                dismissBanner();
              }}
            >
              Jump there
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={dismissBanner}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1">
        {book.format === "pdf" ? (
          <PdfReader
            data={bytes}
            initialPage={initialPage}
            bookmarkedPages={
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
              )
            }
            jumpTo={
              jumpTo && isPdfPosition(jumpTo.position)
                ? { page: jumpTo.position.page, token: jumpTo.token }
                : null
            }
            highlights={highlights.filter(isPdfHighlight)}
            onPosition={onPosition}
            onTextSelected={({ text, page, rects }) =>
              setLastSelection({ text, position: { page, rects } })
            }
          />
        ) : (
          <EpubReader
            data={bytes}
            initial={initialEpub}
            spineCharCounts={book.spineCharCounts}
            jumpTo={
              jumpTo && !isPdfPosition(jumpTo.position)
                ? { position: jumpTo.position, token: jumpTo.token }
                : null
            }
            highlights={highlights.filter(isEpubHighlight)}
            onPosition={onPosition}
            tocOpen={tocOpen}
            onTocOpenChange={setTocOpen}
            onTextSelected={({ text, cfiRange, spineIndex }) =>
              setLastSelection({ text, position: { cfi: cfiRange, spineIndex } })
            }
          />
        )}

        <div className="pointer-events-none absolute right-4 bottom-20 z-20 sm:bottom-24">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                className="pointer-events-auto size-12 rounded-full shadow-md"
                aria-label="Reader menu"
              >
                <MoreHorizontal className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-52">
              {book.format === "epub" ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setTocOpen(true);
                    setMenuOpen(false);
                  }}
                >
                  <List /> Contents
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                disabled={!lastSelection || highlightSaving}
                onSelect={() => void highlightSelection()}
              >
                <Highlighter /> Highlight selection
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={bookmarkSaving || !livePosition}
                onSelect={() => void addBookmark()}
              >
                <BookmarkPlus />
                {bookmarkSaving
                  ? "Bookmarking…"
                  : livePosition
                    ? `Bookmark ${formatPlaceLabel(livePosition)}`
                    : "Bookmark this place"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openAnnotations("bookmarks")}>
                <BookmarkIcon /> View bookmarks
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setNoteOpen(true);
                  setMenuOpen(false);
                }}
              >
                <StickyNote /> Add note
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openAnnotations("highlights")}>
                <NotebookPen /> Annotations
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  setLogOpen(true);
                  setMenuOpen(false);
                }}
              >
                <BookOpen /> Log reading
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleSave()}>
                <Save /> Save progress
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push("/library")}>
                <BookOpen /> Library
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <AnnotationsPanel
        bookId={bookId}
        open={annotationsOpen}
        onOpenChange={setAnnotationsOpen}
        tab={annotationsTab}
        onTabChange={setAnnotationsTab}
        onChanged={() => void refreshAnnotations()}
        onJump={jumpToPosition}
      />
      <LogReadingDialog
        book={book}
        open={logOpen}
        onOpenChange={setLogOpen}
        currentPosition={livePosition}
        onLogged={(progress) => {
          setLastSaved(progress);
          setLivePosition(progress.currentPosition);
        }}
      />

      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add note</DialogTitle>
          </DialogHeader>
          <textarea
            className="mt-2 min-h-28 w-full rounded-md border bg-background px-3 py-2 text-sm"
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            maxLength={5000}
            placeholder="Your note at this place in the book"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteOpen(false)} disabled={noteSaving}>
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

function ReaderTopBar(props: {
  title: string;
  label: string;
  status: SaveStatus;
  error?: string | null;
  onRetry?: () => void;
  onBack: () => void;
  onSave?: () => void;
  onToc?: () => void;
  tocOpen?: boolean;
  onAnnotations?: () => void;
  onHighlight?: () => void;
  highlightEnabled?: boolean;
  highlightBusy?: boolean;
  onBookmark?: () => void;
  bookmarkBusy?: boolean;
  onBookmarksList?: () => void;
  intent?: ReadingIntent;
  onIntentChange?: (intent: ReadingIntent) => void;
}) {
  const {
    title,
    label,
    status,
    error,
    onRetry,
    onBack,
    onSave,
    onToc,
    tocOpen,
    onAnnotations,
    onHighlight,
    highlightEnabled,
    highlightBusy,
    onBookmark,
    bookmarkBusy,
    onBookmarksList,
    intent,
    onIntentChange,
  } = props;
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b px-2 sm:gap-2 sm:px-3">
      <Button variant="ghost" size="icon-sm" aria-label="Back to library" onClick={onBack}>
        <ArrowLeft />
      </Button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-serif text-sm sm:text-[15px]">{title}</p>
        <p className="truncate text-[12px] text-muted-foreground">
          {label}
          {intent === "skim" ? " · Skimming" : ""}
          {statusLabel(status, error)}
        </p>
      </div>
      <div className="flex items-center gap-0.5 sm:gap-1">
        {onIntentChange ? (
          <div className="mr-0.5 flex items-center rounded-md border p-0.5">
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-2", intent === "read" && "bg-secondary")}
              aria-pressed={intent === "read"}
              title="Read — progress % can rise"
              onClick={() => onIntentChange("read")}
            >
              <BookOpen />
              <span className="hidden sm:inline">Read</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-7 px-2", intent === "skim" && "bg-secondary")}
              aria-pressed={intent === "skim"}
              title="Skim — browse without raising %"
              onClick={() => onIntentChange("skim")}
            >
              <ScanSearch />
              <span className="hidden sm:inline">Skim</span>
            </Button>
          </div>
        ) : null}
        {onHighlight ? (
          <Button
            variant={highlightEnabled ? "secondary" : "ghost"}
            size="sm"
            onClick={onHighlight}
            disabled={highlightBusy}
            aria-label="Highlight selection"
            title={highlightEnabled ? "Highlight selection" : "Select text first, then highlight"}
          >
            <Highlighter />
            <span className="hidden sm:inline">{highlightBusy ? "Saving…" : "Highlight"}</span>
          </Button>
        ) : null}
        {onBookmark ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBookmark}
            disabled={bookmarkBusy}
            aria-label="Bookmark this place"
            title="Bookmark this page — open Bookmarks to jump back later"
          >
            <BookmarkPlus />
            <span className="hidden sm:inline">{bookmarkBusy ? "Saving…" : "Bookmark"}</span>
          </Button>
        ) : null}
        {onBookmarksList ? (
          <Button
            variant="ghost"
            size="sm"
            className="hidden sm:inline-flex"
            onClick={onBookmarksList}
            title="View bookmarks"
          >
            View bookmarks
          </Button>
        ) : null}
        {onToc ? (
          <Button
            variant={tocOpen ? "secondary" : "ghost"}
            size="sm"
            className="hidden sm:inline-flex"
            onClick={onToc}
            aria-pressed={tocOpen}
          >
            <List /> Contents
          </Button>
        ) : null}
        {onAnnotations ? (
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={onAnnotations}>
            <NotebookPen /> Notes
          </Button>
        ) : null}
        {onSave ? (
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={onSave}>
            <Save /> Save
          </Button>
        ) : null}
        {status === "error" && onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        ) : null}
      </div>
      <div className="hidden md:block">
        <Brand href="/library" />
      </div>
    </header>
  );
}

function statusLabel(status: SaveStatus, error?: string | null): string {
  if (status === "pending") {return " · Saving soon…";}
  if (status === "saving") {return " · Saving…";}
  if (status === "saved") {return " · Saved";}
  if (status === "error") {return error ? ` · ${error}` : " · Couldn't save";}
  return "";
}
