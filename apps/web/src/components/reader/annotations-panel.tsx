"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Bookmark as BookmarkIcon,
  Check,
  Highlighter,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAnnotations } from "@/hooks/use-annotations";
import { api } from "@/lib/api";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_DOT, HIGHLIGHT_LABEL, HIGHLIGHT_ORDER } from "@/lib/highlight-colors";
import { newIdempotencyKey } from "@/lib/idempotency";
import { formatPlaceLabel, positionFromUnknown } from "@/lib/progress";
import type { ProgressPosition } from "@/lib/progress";
import { cn } from "@/lib/utils";
import "./annotations-panel.css";

export type AnnotationsTab = "notes" | "highlights" | "bookmarks";

const TABS: ReadonlyArray<{ id: AnnotationsTab; label: string; icon: typeof StickyNote }> = [
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "highlights", label: "Highlights", icon: Highlighter },
  { id: "bookmarks", label: "Bookmarks", icon: BookmarkIcon },
];

type Props = {
  bookId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Controlled tab — parent sets this when opening a specific section. */
  tab: AnnotationsTab;
  onTabChange: (tab: AnnotationsTab) => void;
  /** Jump the reader to this bookmark/note place. */
  onJump?: (position: ProgressPosition) => void;
  /** Chapter labels keyed by spine index, so rows read “The Margin as a Workspace”. */
  spineLabels?: Readonly<Record<number, string>>;
  /** Current reading place, so “Add note” lands where the reader is. */
  currentPosition?: ProgressPosition | null;
  /** Add a note at the current place (opens the shell's note editor). */
  onAddNote?: () => void;
  /** Add a bookmark at the current place. */
  onAddBookmark?: () => void;
  onAddHighlightNote?: (highlight: Highlight) => void;
  /** "docked" renders beside the book on wide screens and stays open on jump; "sheet" uses a drawer. */
  mode?: "sheet" | "docked";
  readerTheme?: "light" | "dark";
};

const NOTE_MAX = 5000;

export function AnnotationsPanel({
  bookId,
  open,
  onOpenChange,
  tab,
  onTabChange,
  onJump,
  spineLabels,
  currentPosition,
  onAddNote,
  onAddBookmark,
  onAddHighlightNote,
  mode = "sheet",
  readerTheme,
}: Props) {
  const query = useAnnotations(bookId);
  const { highlights, bookmarks, notes } = query;
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteSaving, setNoteSaving] = useState(false);
  const [mutationBusy, setMutationBusy] = useState(false);
  const mutationLock = useRef(false);
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [bookmarkDraft, setBookmarkDraft] = useState("");

  const place = (position: unknown) => formatPlaceLabel(position, spineLabels);

  /** One request → invalidate → toast path for every annotation change. */
  async function runMutation(
    request: () => Promise<unknown>,
    fallbackError: string,
    successMessage?: string,
  ) {
    if (mutationLock.current) {
      return false;
    }
    mutationLock.current = true;
    setMutationBusy(true);
    try {
      await request();
      if (successMessage) {
        toast.success(successMessage);
      }
      await query.invalidate();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : fallbackError);
      return false;
    } finally {
      mutationLock.current = false;
      setMutationBusy(false);
    }
  }

  function deleteHighlight(id: string) {
    return runMutation(
      () => api(`/highlights/${id}`, { method: "DELETE", idempotencyKey: newIdempotencyKey() }),
      "Couldn't remove the highlight.",
      "Highlight removed",
    );
  }

  function setColor(id: string, color: HighlightColor) {
    return runMutation(
      () =>
        api(`/highlights/${id}`, {
          method: "PATCH",
          body: { color },
          idempotencyKey: newIdempotencyKey(),
        }),
      "Couldn't change the highlight color.",
    );
  }

  function deleteBookmark(id: string) {
    return runMutation(
      () => api(`/bookmarks/${id}`, { method: "DELETE", idempotencyKey: newIdempotencyKey() }),
      "Couldn't delete the bookmark.",
      "Bookmark removed",
    );
  }

  function renameBookmark(id: string, label: string) {
    return runMutation(
      () =>
        api(`/bookmarks/${id}`, {
          method: "PATCH",
          body: { label: label.trim() || null },
          idempotencyKey: newIdempotencyKey(),
        }),
      "Couldn't rename the bookmark.",
    );
  }

  function deleteNote(id: string) {
    return runMutation(
      () => api(`/notes/${id}`, { method: "DELETE", idempotencyKey: newIdempotencyKey() }),
      "Couldn't delete the note.",
      "Note deleted",
    );
  }

  /** Draft survives a failed save; Retry re-sends the same text. */
  async function saveNote(id: string) {
    const body = noteDraft.trim();
    if (!body || noteSaving) {
      return;
    }
    setNoteSaving(true);
    setNoteError(null);
    try {
      await api(`/notes/${id}`, {
        method: "PATCH",
        body: { body },
        idempotencyKey: newIdempotencyKey(),
      });
      setEditingNoteId(null);
      setNoteDraft("");
      toast.success("Note saved");
      await query.invalidate();
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : "Couldn't save the note.");
    } finally {
      setNoteSaving(false);
    }
  }

  function jump(position: unknown) {
    const pos = positionFromUnknown(position);
    if (!pos) {
      toast.error("This annotation has no place to jump to.");
      return;
    }
    onJump?.(pos);
    // Keep the docked study panel open while jumping; close the mobile sheet to return to the book.
    if (mode === "sheet") {
      onOpenChange(false);
    }
  }

  function renderHighlights() {
    if (highlights.length === 0) {
      return (
        <PanelEmpty
          icon={<Highlighter aria-hidden="true" />}
          title="No highlights yet"
          body="Select a passage while reading, then choose a color to keep it."
        />
      );
    }
    return (
      <ul className="annotation-list">
        {highlights.map((h) => (
          <li key={h.id} className="annotation-row">
            <div className="annotation-row-top">
              <button
                type="button"
                className="annotation-place font-mono"
                onClick={() => jump(h.position)}
                title="Jump to this passage"
              >
                <span
                  className="annotation-dot"
                  style={{ backgroundColor: HIGHLIGHT_DOT[h.color] }}
                  aria-hidden="true"
                />
                {place(h.position)}
              </button>
              <div className="annotation-swatches" role="group" aria-label="Highlight color">
                {HIGHLIGHT_ORDER.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={cn("annotation-swatch", h.color === color && "is-selected")}
                    aria-label={`Use ${HIGHLIGHT_LABEL[color].toLowerCase()}`}
                    aria-pressed={h.color === color}
                    disabled={mutationBusy}
                    onClick={() => void setColor(h.id, color)}
                  >
                    <span
                      className="annotation-dot"
                      style={{ backgroundColor: HIGHLIGHT_DOT[color] }}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="annotation-quote text-left"
              style={{ borderLeftColor: HIGHLIGHT_DOT[h.color] }}
              onClick={() => jump(h.position)}
            >
              {h.textSnapshot}
            </button>
            <div className="annotation-actions">
              {onAddHighlightNote ? (
                <button
                  type="button"
                  className="annotation-link"
                  onClick={() => onAddHighlightNote(h)}
                >
                  <StickyNote aria-hidden="true" /> Add note
                </button>
              ) : (
                <span className="annotation-kind">Highlight</span>
              )}
              <button
                type="button"
                className="annotation-link is-danger"
                disabled={mutationBusy}
                onClick={() => void deleteHighlight(h.id)}
              >
                <Trash2 aria-hidden="true" /> Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  function renderBookmarks() {
    if (bookmarks.length === 0) {
      return (
        <PanelEmpty
          icon={<BookmarkIcon aria-hidden="true" />}
          title="No bookmarks yet"
          body="Mark your current place to come back to it later."
          action={
            onAddBookmark ? (
              <Button type="button" variant="outline" size="sm" onClick={onAddBookmark}>
                <Plus /> Bookmark current location
              </Button>
            ) : null
          }
        />
      );
    }
    return (
      <ul className="annotation-list">
        {bookmarks.map((b) => {
          const label = place(b.position);
          return (
            <li key={b.id} className="annotation-row">
              <div className="annotation-row-top">
                <button
                  type="button"
                  className="annotation-place font-mono"
                  onClick={() => jump(b.position)}
                  title="Jump to this bookmark"
                >
                  <BookmarkIcon className="annotation-bookmark-icon" aria-hidden="true" />
                  {label}
                </button>
                <div className="annotation-actions-inline">
                  <button
                    type="button"
                    className="annotation-icon-button"
                    aria-label={`Rename bookmark at ${label}`}
                    disabled={mutationBusy}
                    onClick={() => {
                      setEditingBookmarkId(b.id);
                      setBookmarkDraft(b.label ?? "");
                    }}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="annotation-icon-button is-danger"
                    aria-label={`Delete bookmark at ${label}`}
                    disabled={mutationBusy}
                    onClick={() => void deleteBookmark(b.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </div>
              {editingBookmarkId === b.id ? (
                <form
                  className="annotation-editor"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void renameBookmark(b.id, bookmarkDraft).then((saved) => {
                      if (saved) {
                        setEditingBookmarkId(null);
                      }
                    });
                  }}
                >
                  <label htmlFor={`bookmark-${b.id}`}>Bookmark label</label>
                  <input
                    id={`bookmark-${b.id}`}
                    className="annotation-textarea"
                    value={bookmarkDraft}
                    maxLength={80}
                    onChange={(event) => setBookmarkDraft(event.target.value)}
                    autoFocus
                  />
                  <div className="annotation-editor-actions">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingBookmarkId(null)}
                      disabled={mutationBusy}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={mutationBusy}>
                      Save label
                    </Button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  className="annotation-bookmark-title"
                  onClick={() => jump(b.position)}
                >
                  {b.label?.trim() ? b.label.trim() : "Bookmarked location"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  function renderNotes() {
    if (notes.length === 0) {
      return (
        <PanelEmpty
          icon={<StickyNote aria-hidden="true" />}
          title="No notes yet"
          body="Keep a thought at your current place, or attach one to a highlighted passage."
          action={
            onAddNote ? (
              <Button type="button" variant="outline" size="sm" onClick={onAddNote}>
                <Plus /> Add note
              </Button>
            ) : null
          }
        />
      );
    }
    return (
      <ul className="annotation-list">
        {notes.map((n) => {
          const editing = editingNoteId === n.id;
          const highlight = highlights.find((item) => item.id === n.highlightId);
          const notePosition = n.position ?? highlight?.position;
          return (
            <li key={n.id} className="annotation-row">
              <div className="annotation-row-top">
                <button
                  type="button"
                  className="annotation-place font-mono"
                  onClick={() => notePosition && jump(notePosition)}
                  disabled={!notePosition}
                >
                  <StickyNote className="annotation-note-icon" aria-hidden="true" />
                  {notePosition ? place(notePosition) : "Note"}
                </button>
                <span className="annotation-kind">
                  {n.highlightId ? "Passage note" : "Location note"}
                </span>
              </div>
              {highlight ? (
                <blockquote
                  className="annotation-quote"
                  style={{ borderLeftColor: HIGHLIGHT_DOT[highlight.color] }}
                >
                  {highlight.textSnapshot}
                </blockquote>
              ) : null}

              {editing ? (
                <div className="annotation-editor">
                  <label className="annotation-editor-label" htmlFor={`note-${n.id}`}>
                    Note
                  </label>
                  <textarea
                    id={`note-${n.id}`}
                    className="annotation-textarea"
                    value={noteDraft}
                    maxLength={NOTE_MAX}
                    onChange={(event) => setNoteDraft(event.target.value)}
                  />
                  {noteError ? (
                    <p className="annotation-inline-error" role="alert">
                      <span>{noteError} Your draft is kept.</span>
                      <button
                        type="button"
                        className="annotation-link"
                        disabled={noteSaving}
                        onClick={() => void saveNote(n.id)}
                      >
                        Try again
                      </button>
                    </p>
                  ) : null}
                  <div className="annotation-editor-actions">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingNoteId(null);
                        setNoteError(null);
                      }}
                      disabled={noteSaving}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void saveNote(n.id)}
                      disabled={noteSaving || !noteDraft.trim()}
                    >
                      <Check /> {noteSaving ? "Saving…" : "Save"}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="annotation-note-body">{n.body}</p>
                  <div className="annotation-actions">
                    <button
                      type="button"
                      className="annotation-link"
                      onClick={() => {
                        setEditingNoteId(n.id);
                        setNoteDraft(n.body);
                        setNoteError(null);
                      }}
                    >
                      <Pencil aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      className="annotation-link is-danger"
                      disabled={mutationBusy}
                      onClick={() => void deleteNote(n.id)}
                    >
                      <Trash2 aria-hidden="true" /> Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  let content: ReactNode;
  if (query.isLoading) {
    content = (
      <div className="annotation-skeletons" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading annotations</span>
        {[0, 1, 2].map((row) => (
          <div key={row} className="annotation-skeleton">
            <div className="bg-r5-muted h-3 w-24 rounded-r5-sm" />
            <div className="bg-r5-muted mt-2.5 h-3 w-full rounded-r5-sm" />
            <div className="bg-r5-muted mt-2 h-3 w-2/3 rounded-r5-sm" />
          </div>
        ))}
      </div>
    );
  } else if (query.isError) {
    content = (
      <div className="annotation-error" role="alert">
        <p>
          {query.error instanceof Error
            ? query.error.message
            : "Couldn't load this book's annotations."}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  } else if (tab === "highlights") {
    content = renderHighlights();
  } else if (tab === "bookmarks") {
    content = renderBookmarks();
  } else {
    content = renderNotes();
  }

  const counts: Record<AnnotationsTab, number> = {
    notes: notes.length,
    highlights: highlights.length,
    bookmarks: bookmarks.length,
  };

  const tabsBar = (
    <div className="annotation-tabs" role="tablist" aria-label="Annotation categories">
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`annotation-tab-${id}`}
          aria-controls="annotation-tab-content"
          tabIndex={tab === id ? 0 : -1}
          aria-selected={tab === id}
          className="annotation-tab"
          onClick={() => onTabChange(id)}
          onKeyDown={(event) => {
            const index = TABS.findIndex((item) => item.id === id);
            const next =
              event.key === "ArrowRight"
                ? (index + 1) % TABS.length
                : event.key === "ArrowLeft"
                  ? (index + TABS.length - 1) % TABS.length
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? TABS.length - 1
                      : null;
            if (next === null) {
              return;
            }
            event.preventDefault();
            onTabChange(TABS[next].id);
            document.getElementById(`annotation-tab-${TABS[next].id}`)?.focus();
          }}
        >
          <Icon aria-hidden="true" />
          {label}
          {counts[id] > 0 ? <span className="annotation-count">{counts[id]}</span> : null}
        </button>
      ))}
    </div>
  );

  const addAction =
    tab === "bookmarks"
      ? onAddBookmark
        ? { label: "Bookmark here", run: onAddBookmark }
        : null
      : onAddNote
        ? { label: "Add note", run: onAddNote }
        : null;

  const subbar = (
    <div className="annotation-subbar">
      <span className="annotation-subbar-hint">
        {tab === "bookmarks"
          ? currentPosition
            ? `Saving at ${place(currentPosition)}`
            : "Saved places in this book"
          : currentPosition
            ? `At ${place(currentPosition)}`
            : "This book"}
      </span>
      {addAction ? (
        <Button type="button" variant="outline" size="sm" onClick={addAction.run}>
          <Plus /> {addAction.label}
        </Button>
      ) : null}
    </div>
  );

  if (mode === "docked") {
    if (!open) {
      return null;
    }
    return (
      <aside
        aria-label="Annotations"
        className="annotation-docked bg-r5-surface border-r5-border flex h-full w-[320px] shrink-0 flex-col border-l"
      >
        <div className="annotation-panel-header">
          <div>
            <h2 className="font-sans text-[15px] font-semibold text-r5-fg">Annotations</h2>
            <p className="text-r5-fg-muted mt-0.5 text-[12px]">
              Stays open beside the book while you read.
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close annotations"
            onClick={() => onOpenChange(false)}
          >
            <X />
          </Button>
        </div>
        {tabsBar}
        {subbar}
        <div
          className="annotation-body"
          id="annotation-tab-content"
          role="tabpanel"
          aria-labelledby={`annotation-tab-${tab}`}
        >
          {content}
        </div>
      </aside>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="annotation-sheet flex w-full flex-col gap-0 sm:max-w-md"
        data-reader-theme={readerTheme}
      >
        <SheetHeader className="annotation-panel-header">
          <SheetTitle className="font-sans text-[15px] font-semibold text-r5-fg">
            Annotations
          </SheetTitle>
          <SheetDescription className="text-r5-fg-muted text-[12.5px]">
            Highlights mark text. Bookmarks mark a place. Notes are your own words.
          </SheetDescription>
        </SheetHeader>
        {tabsBar}
        {subbar}
        <div
          className="annotation-body"
          id="annotation-tab-content"
          role="tabpanel"
          aria-labelledby={`annotation-tab-${tab}`}
        >
          {content}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PanelEmpty({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="annotation-empty">
      <span className="annotation-empty-icon" aria-hidden="true">
        {icon}
      </span>
      <p className="annotation-empty-title">{title}</p>
      <p className="annotation-empty-body">{body}</p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
