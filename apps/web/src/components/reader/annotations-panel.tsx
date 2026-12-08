"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark as BookmarkIcon, Highlighter, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { api } from '@/lib/api';
import type { Bookmark, Highlight, HighlightColor, Note } from '@/lib/api';
import { newIdempotencyKey } from "@/lib/idempotency";
import { formatPlaceLabel, positionFromUnknown } from '@/lib/progress';
import type { ProgressPosition } from '@/lib/progress';
import { cn } from "@/lib/utils";

const COLORS: Array<{ id: HighlightColor; className: string; label: string }> = [
  { id: "yellow", className: "bg-amber-300", label: "Yellow" },
  { id: "green", className: "bg-emerald-300", label: "Green" },
  { id: "blue", className: "bg-sky-300", label: "Blue" },
  { id: "pink", className: "bg-rose-300", label: "Pink" },
];

export type AnnotationsTab = "highlights" | "bookmarks" | "notes";

type Props = {
  bookId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Controlled tab — parent sets this when opening a specific section. */
  tab: AnnotationsTab;
  onTabChange: (tab: AnnotationsTab) => void;
  onChanged?: () => void;
  /** Jump the reader to this bookmark/note place and close the sheet. */
  onJump?: (position: ProgressPosition) => void;
};

export function AnnotationsPanel({
  bookId,
  open,
  onOpenChange,
  tab,
  onTabChange,
  onChanged,
  onJump,
}: Props) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["annotations", bookId],
    enabled: open,
    queryFn: async () => {
      const [h, b, n] = await Promise.all([
        api<{ highlights: Array<Highlight> }>(`/books/${bookId}/highlights`),
        api<{ bookmarks: Array<Bookmark> }>(`/books/${bookId}/bookmarks`),
        api<{ notes: Array<Note> }>(`/books/${bookId}/notes`),
      ]);
      return { highlights: h.highlights, bookmarks: b.bookmarks, notes: n.notes };
    },
  });

  const highlights = query.data?.highlights ?? [];
  const bookmarks = query.data?.bookmarks ?? [];
  const notes = query.data?.notes ?? [];

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ["annotations", bookId] });
    onChanged?.();
  }

  async function deleteHighlight(id: string) {
    try {
      await api(`/highlights/${id}`, { method: "DELETE", idempotencyKey: newIdempotencyKey() });
      await invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete.");
    }
  }

  async function setColor(id: string, color: HighlightColor) {
    try {
      await api(`/highlights/${id}`, {
        method: "PATCH",
        body: { color },
        idempotencyKey: newIdempotencyKey(),
      });
      await invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update color.");
    }
  }

  async function deleteBookmark(id: string) {
    try {
      await api(`/bookmarks/${id}`, { method: "DELETE", idempotencyKey: newIdempotencyKey() });
      toast.success("Bookmark removed");
      await invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete.");
    }
  }

  async function renameBookmark(id: string, label: string) {
    try {
      await api(`/bookmarks/${id}`, {
        method: "PATCH",
        body: { label: label.trim() || null },
        idempotencyKey: newIdempotencyKey(),
      });
      await invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't rename.");
    }
  }

  async function deleteNote(id: string) {
    try {
      await api(`/notes/${id}`, { method: "DELETE", idempotencyKey: newIdempotencyKey() });
      await invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete.");
    }
  }

  function jump(position: unknown) {
    const pos = positionFromUnknown(position);
    if (!pos) {
      toast.error("This bookmark has no place to jump to.");
      return;
    }
    onJump?.(pos);
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Annotations</SheetTitle>
          <SheetDescription>
            Highlights mark text. Bookmarks mark a place to return to. Notes are your comments.
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex gap-1 border-b pb-2">
          {(
            [
              ["highlights", "Highlights", Highlighter],
              ["bookmarks", "Bookmarks", BookmarkIcon],
              ["notes", "Notes", StickyNote],
            ] as const
          ).map(([id, label, Icon]) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? "secondary" : "ghost"}
              onClick={() => onTabChange(id)}
            >
              <Icon /> {label}
              {id === "bookmarks" && bookmarks.length > 0 ? (
                <span className="text-muted-foreground">({bookmarks.length})</span>
              ) : null}
            </Button>
          ))}
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {query.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : query.isError ? (
            <p className="text-sm text-destructive">
              {query.error instanceof Error ? query.error.message : "Couldn't load annotations."}
            </p>
          ) : tab === "highlights" ? (
            highlights.length === 0 ? (
              <Empty text="Select text, then tap Highlight in the top bar." />
            ) : (
              <ul className="grid gap-3">
                {highlights.map((h) => (
                  <li key={h.id} className="rounded-md border p-3">
                    <p className="text-sm leading-relaxed">{h.textSnapshot}</p>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex gap-1">
                        {COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            aria-label={c.label}
                            className={cn(
                              "size-5 rounded-full border",
                              c.className,
                              h.color === c.id && "ring-2 ring-ring ring-offset-1",
                            )}
                            onClick={() => void setColor(h.id, c.id)}
                          />
                        ))}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Delete highlight"
                        onClick={() => void deleteHighlight(h.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : tab === "bookmarks" ? (
            bookmarks.length === 0 ? (
              <Empty text="Bookmark the page you’re on from the menu — then tap a bookmark here to jump back." />
            ) : (
              <ul className="grid gap-2">
                {bookmarks.map((b) => {
                  const place = formatPlaceLabel(b.position);
                  return (
                    <li key={b.id} className="rounded-md border p-3">
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() => jump(b.position)}
                      >
                        <p className="font-medium text-sm">
                          {b.label?.trim() ? b.label.trim() : place}
                        </p>
                        {b.label?.trim() ? (
                          <p className="mt-0.5 text-[12px] text-muted-foreground">{place}</p>
                        ) : (
                          <p className="mt-0.5 text-[12px] text-muted-foreground">Tap to jump here</p>
                        )}
                      </button>
                      <div className="mt-2 flex items-center gap-2">
                        <Input
                          defaultValue={b.label ?? ""}
                          key={`${b.id}-${b.label ?? ""}`}
                          placeholder="Optional name"
                          maxLength={80}
                          className="h-8 flex-1"
                          aria-label={`Name for ${place}`}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={(e) => {
                            if (e.target.value !== (b.label ?? "")) {
                              void renameBookmark(b.id, e.target.value);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {(e.target as HTMLInputElement).blur();}
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete bookmark at ${place}`}
                          onClick={() => void deleteBookmark(b.id)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : notes.length === 0 ? (
            <Empty text="Add a note from the reader menu." />
          ) : (
            <ul className="grid gap-3">
              {notes.map((n) => (
                <li key={n.id} className="rounded-md border p-3">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>
                  {n.position ? (
                    <button
                      type="button"
                      className="mt-2 text-[12px] text-muted-foreground underline-offset-2 hover:underline"
                      onClick={() => jump(n.position)}
                    >
                      {formatPlaceLabel(n.position)} · Jump
                    </button>
                  ) : null}
                  <div className="mt-2 flex justify-end">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete note"
                      onClick={() => void deleteNote(n.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="text-sm text-muted-foreground">{text}</p>;
}
