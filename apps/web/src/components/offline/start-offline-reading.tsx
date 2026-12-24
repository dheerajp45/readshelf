"use client";

import { useState } from "react";
import { Check, Search, Timer, Upload } from "lucide-react";
import { toast } from "sonner";
import { BookCover } from "@/components/library/book-cover";
import { useIsOnline } from "@/components/library/library-ui";
import { UploadDialog } from "@/components/library/upload-dialog";
import { LogReadingDialog } from "@/components/reader/log-reading-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Book } from "@/lib/api";
import { startOfflineTimer, useOfflineTimer } from "@/lib/offline-reading";
import { useBooks, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

const SEARCH_FROM = 7;

function byLastRead(a: Book, b: Book) {
  return (b.progressUpdatedAt ?? b.createdAt).localeCompare(a.progressUpdatedAt ?? a.createdAt);
}

/** "Start offline reading": choose the book in your hands, then time it or log it (D114). */
export function StartOfflineReading({ className }: { className?: string }) {
  const { data: books } = useBooks();
  const { data: me } = useMe();
  const isOnline = useIsOnline();
  const timer = useOfflineTimer();
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logging, setLogging] = useState<Book | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const running = Boolean(timer && books?.some((b) => b.id === timer.bookId));
  const library = me?.library;
  const canUpload = Boolean(
    library &&
      me?.user.emailVerified &&
      library.uploadsEnabled &&
      library.usedBytes < library.quotaBytes &&
      isOnline,
  );
  const needle = query.trim().toLowerCase();
  const sorted = [...(books ?? [])].sort(byLastRead);
  const shown = needle
    ? sorted.filter((b) => `${b.title} ${b.author ?? ""}`.toLowerCase().includes(needle))
    : sorted;
  const selected = books?.find((b) => b.id === selectedId) ?? null;

  function openPicker() {
    setSelectedId(null);
    setQuery("");
    setOpen(true);
  }

  function start() {
    if (!selected) {
      return;
    }
    if (!startOfflineTimer(selected.id)) {
      toast.error("This browser blocks saved data, so the timer can't run. Log the time instead.");
      return;
    }
    setOpen(false);
  }

  return (
    <>
      {running ? null : (
        <Button size="md" className={cn("rounded-full! px-4", className)} onClick={openPicker}>
          <Timer strokeWidth={1.75} /> Start offline reading
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] rounded-[24px]! p-5 sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Start offline reading</DialogTitle>
            <DialogDescription>Choose the book you have with you.</DialogDescription>
          </DialogHeader>

          <div className="-mx-2 grid content-start gap-1 overflow-y-auto px-2 py-1">
            {sorted.length >= SEARCH_FROM ? (
              <label className="mb-2 flex h-11 items-center gap-2.5 rounded-full bg-r5-muted px-4 focus-within:shadow-[0_0_0_3px_var(--color-r5-focus)]">
                <Search className="size-4 text-r5-fg-muted" strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only">Find a book</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find a book"
                  className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-r5-fg-muted sm:text-[14px]"
                />
              </label>
            ) : null}

            <ul aria-label="Choose a book" className="grid gap-1">
              {shown.map((book) => {
                const active = book.id === selectedId;
                return (
                  <li key={book.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedId(book.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-[16px] p-2 text-left transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                        active ? "bg-r5-accent-soft" : "hover:bg-r5-muted",
                      )}
                    >
                      <span className="w-9 shrink-0">
                        <BookCover book={book} size="thumb" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{book.title}</span>
                        <span className="block truncate text-[13px] text-r5-fg-muted">
                          {book.author || "Unknown author"}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-6 shrink-0 place-items-center rounded-full transition-opacity duration-150",
                          active ? "bg-r5-accent text-r5-on-accent" : "opacity-0",
                        )}
                      >
                        <Check className="size-3.5" strokeWidth={2.5} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {needle && shown.length === 0 ? (
              <p className="px-2 py-3 text-r5-fg-muted">No book matches “{query.trim()}”.</p>
            ) : null}

            <button
              type="button"
              disabled={!canUpload}
              onClick={() => {
                setOpen(false);
                setUploading(true);
              }}
              className="flex w-full items-center gap-3 rounded-[16px] p-2 text-left font-medium transition-colors duration-150 hover:bg-r5-muted focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none disabled:pointer-events-none disabled:text-r5-fg-subtle"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-r5-muted">
                <Upload className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              Upload a new book
            </button>
          </div>

          <div className="grid gap-2 pt-1">
            <Button size="lg" className="w-full rounded-full!" disabled={!selected} onClick={start}>
              <Timer strokeWidth={1.75} /> Start timer
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="w-full rounded-full!"
              disabled={!selected}
              onClick={() => {
                setOpen(false);
                setLogging(selected);
              }}
            >
              I already read, log it
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {library ? (
        <UploadDialog
          open={uploading}
          onOpenChange={(next) => {
            setUploading(next);
            // Back to the chooser, where the new book is now first in the list.
            if (!next) {
              openPicker();
            }
          }}
          library={library}
        />
      ) : null}
      {logging ? (
        <LogReadingDialog
          book={logging}
          open
          onOpenChange={(next) => !next && setLogging(null)}
        />
      ) : null}
    </>
  );
}
