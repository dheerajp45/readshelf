"use client";

import type { ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  Check,
  Highlighter,
  List,
  Moon,
  MoreHorizontal,
  NotebookPen,
  Save,
  ScanSearch,
  StickyNote,
  Sun,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSaveState } from "@/hooks/use-progress-saver";
import type { ReadingIntent } from "@/hooks/use-progress-saver";
import { formatPlaceLabel } from "@/lib/progress";
import type { SaveStatus } from "@/lib/progress";
import { cn } from "@/lib/utils";
import type { AnnotationsTab } from "./annotations-panel";
import { describePlace } from "./reader-place";
import type { ReaderBook } from "./reader-place";
import { useReaderPlace } from "./reader-place-store";
import type { ReaderPlaceStore } from "./reader-place-store";
import type { PlaceSaveQueue } from "./reader-save-queue";
import { BackToLibrary } from "./reader-state-pages";

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: "",
  pending: "Saving soon…",
  saving: "Saving…",
  saved: "Saved",
  error: "Couldn't save",
};

type PlaceProps = { place: ReaderPlaceStore; queue: PlaceSaveQueue };

/** Place and save state. It follows every move, so it subscribes on its own. */
function PlaceAndSaveStatus({ book, place, queue }: PlaceProps & { book: ReaderBook }) {
  const { status: saveStatus, lastSaved, paused } = useSaveState(queue);
  // "Saved" next to a place that isn't being saved would be wrong (D126).
  const status = paused && saveStatus === "saved" ? "idle" : saveStatus;
  const text = paused && status === "idle" ? "Saving paused" : SAVE_TEXT[status];
  const { label } = describePlace(book, useReaderPlace(place), lastSaved);
  return (
    <div className="reader-meta">
      {status === "saved" ? (
        <Check className="reader-save-check" aria-hidden="true" />
      ) : (
        <span className="reader-save-dot" data-state={status} aria-hidden="true" />
      )}
      <span className="reader-location font-mono tabular-nums">{label}</span>
      {text ? (
        <span className="reader-meta-sep" aria-hidden="true">
          ·
        </span>
      ) : null}
      <span className="reader-save-text" data-state={status} role="status">
        {text}
      </span>
      {status === "error" ? (
        <button
          type="button"
          className="reader-inline-retry"
          onClick={() => void queue.flush()}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

function SaveButton({ place, queue, onSave }: PlaceProps & { onSave: () => void }) {
  const { status } = useSaveState(queue);
  const { position } = useReaderPlace(place);
  return (
    <Button
      variant="outline"
      size="sm"
      className="reader-save-button"
      aria-label="Save progress"
      disabled={!position || status === "saving"}
      onClick={onSave}
      title="Save your exact current place"
    >
      <Save />
      <span className="reader-wide-only">Save progress</span>
    </Button>
  );
}

function BookmarkItem({
  place,
  spineLabels,
  busy,
  onSelect,
}: {
  place: ReaderPlaceStore;
  spineLabels: Readonly<Record<number, string>>;
  busy: boolean;
  onSelect: () => void;
}) {
  const { position } = useReaderPlace(place);
  return (
    <DropdownMenuItem disabled={busy || !position} onSelect={onSelect}>
      <BookmarkPlus />
      {position ? `Bookmark ${formatPlaceLabel(position, spineLabels)}` : "Bookmark this place"}
    </DropdownMenuItem>
  );
}

const INTENTS = [
  { value: "read", label: "Read", icon: BookOpen, title: "Read: your progress can rise" },
  {
    value: "skim",
    label: "Skim",
    icon: ScanSearch,
    title: "Skim: browse without raising your progress",
  },
] as const;

export function ReaderTopbar({
  book,
  place,
  queue,
  ready,
  readerDark,
  onToggleDark,
  intent,
  onIntentChange,
  panel,
  onTogglePanel,
  onOpenAnnotations,
  annotationCount,
  displayOpen,
  onDisplayOpenChange,
  displayControls,
  menuOpen,
  onMenuOpenChange,
  spineLabels,
  bookmarkBusy,
  onBookmark,
  onAddNote,
  onSave,
  onLog,
}: PlaceProps & {
  book: ReaderBook;
  ready: boolean;
  readerDark: boolean;
  onToggleDark: () => void;
  intent: ReadingIntent;
  onIntentChange: (intent: ReadingIntent) => void;
  panel: "contents" | "annotations" | null;
  onTogglePanel: (panel: "contents" | "annotations", trigger: HTMLElement) => void;
  onOpenAnnotations: (tab: AnnotationsTab) => void;
  annotationCount: number;
  displayOpen: boolean;
  onDisplayOpenChange: (open: boolean) => void;
  displayControls: ReactNode;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  spineLabels: Readonly<Record<number, string>>;
  bookmarkBusy: boolean;
  onBookmark: () => void;
  onAddNote: () => void;
  onSave: () => void;
  onLog: () => void;
}) {
  const router = useRouter();
  const theme = readerDark ? "dark" : "light";
  return (
    <header className="reader-topbar">
      <div className="reader-topbar-left">
        <BackToLibrary />
        <div className="reader-title-block">
          <div className="reader-title-row">
            <h1 className="reader-title" title={book.title}>
              {book.title}
            </h1>
            {book.author ? <span className="reader-author">{book.author}</span> : null}
          </div>
          <PlaceAndSaveStatus book={book} place={place} queue={queue} />
        </div>
      </div>

      <div className="reader-topbar-right">
        <div className="reader-intent" role="group" aria-label="Reading intent">
          {INTENTS.map(({ value, label, icon: Icon, title }) => (
            <Button
              key={value}
              variant="ghost"
              size="sm"
              className={cn("reader-intent-button", intent === value && "is-active")}
              aria-label={label}
              aria-pressed={intent === value}
              title={title}
              onClick={() => onIntentChange(value)}
            >
              <Icon />
              <span className="reader-wide-only">{label}</span>
            </Button>
          ))}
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
          onClick={(event) => onTogglePanel("contents", event.currentTarget)}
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
          onClick={(event) => onTogglePanel("annotations", event.currentTarget)}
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
          onClick={onToggleDark}
          title={readerDark ? "Switch reader to light mode" : "Switch reader to dark mode"}
        >
          {readerDark ? <Sun /> : <Moon />}
          <span className="reader-wide-only">{readerDark ? "Light" : "Dark"}</span>
        </Button>

        <Popover.Root open={displayOpen} onOpenChange={onDisplayOpenChange}>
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
              data-reader-theme={theme}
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
                  onClick={() => onDisplayOpenChange(false)}
                >
                  <X />
                </Button>
              </div>
              {displayControls}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <SaveButton place={place} queue={queue} onSave={onSave} />

        <DropdownMenu open={menuOpen} onOpenChange={onMenuOpenChange}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="More reading actions"
              className="reader-tool-button reader-more-trigger"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="reader-more-menu w-60" data-reader-theme={theme}>
            <DropdownMenuLabel>Reading</DropdownMenuLabel>
            <BookmarkItem
              place={place}
              spineLabels={spineLabels}
              busy={bookmarkBusy}
              onSelect={onBookmark}
            />
            <DropdownMenuItem onSelect={onAddNote} disabled={!ready}>
              <StickyNote /> Add note here
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onSave} disabled={!ready}>
              <Save /> Save progress
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onLog}>
              <BookOpen /> Log reading
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onOpenAnnotations("highlights")}>
              <Highlighter /> Highlights
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenAnnotations("bookmarks")}>
              <BookmarkIcon /> Bookmarks
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onOpenAnnotations("notes")}>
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
  );
}
