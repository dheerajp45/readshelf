"use client";

import { useEffect, useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import type { Book } from "@/lib/api";
import {
  activitySettingsKey,
  initializeAccountTimezone,
  invalidateActivityAfterProgress,
} from "@/lib/activity-queries";
import type { ActivitySettings } from "@/lib/activity-queries";
import { newIdempotencyKey } from "@/lib/idempotency";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";
import {
  epubPercentToPosition,
  isPdfPosition,
  isPositionBehind,
  percentFromPosition,
  positionFromUnknown,
} from "@/lib/progress";
import { queryKeys } from "@/lib/queries";

export type OfflineLogResult = {
  progress: ProgressPayload;
  behind: boolean;
  movedCurrent: boolean;
};

type Props = {
  book: Book;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Live place in the reader. Omit to use the book's saved place (Library). */
  currentPosition?: ProgressPosition | null;
  /** Runs before the log is sent (the reader saves its pending place first). */
  beforeLog?: () => Promise<unknown>;
  onLogged?: (result: OfflineLogResult, sent: { moveCurrentBack: boolean }) => void;
  readerTheme?: "light" | "dark";
};

const MAX_MINUTES = 24 * 60;

/** `YYYY-MM-DD` for today in an IANA timezone (falls back to the browser zone). */
function todayInZone(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA").format(new Date());
  }
}

function placeLabel(book: Book, position: ProgressPosition): string {
  if (isPdfPosition(position)) {
    return `page ${position.page}`;
  }
  const percent = percentFromPosition({
    position,
    totalPages: null,
    spineCharCounts: book.spineCharCounts ?? [],
    totalChars: book.totalChars,
  });
  return `${percent}%`;
}

/**
 * Log reading done on a paper copy or anywhere outside this app (D007, D021, D091).
 * Not a fallback for losing the network in the app (D053/D056).
 */
export function LogReadingDialog({
  book,
  open,
  onOpenChange,
  currentPosition,
  beforeLog,
  onLogged,
  readerTheme,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-reader-theme={readerTheme}>
        {/* Content unmounts when closed, so every open starts from fresh defaults. */}
        <LogReadingForm
          book={book}
          currentPosition={
            currentPosition === undefined ? positionFromUnknown(book.currentPosition) : currentPosition
          }
          onClose={() => onOpenChange(false)}
          beforeLog={beforeLog}
          onLogged={onLogged}
        />
      </DialogContent>
    </Dialog>
  );
}

function LogReadingForm({
  book,
  currentPosition,
  onClose,
  beforeLog,
  onLogged,
}: {
  book: Book;
  currentPosition: ProgressPosition | null;
  onClose: () => void;
  beforeLog?: Props["beforeLog"];
  onLogged?: Props["onLogged"];
}) {
  const queryClient = useQueryClient();
  const ids = useId();
  const isPdf = book.format === "pdf";

  // Account timezone decides which calendar day the minutes count on (D109).
  const settings = useQuery({
    queryKey: activitySettingsKey,
    queryFn: () => api<ActivitySettings>("/activity/settings"),
    staleTime: 60_000,
  });
  useEffect(() => {
    void initializeAccountTimezone(queryClient);
  }, [queryClient]);
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const timeZone = settings.data?.readingTimezone || browserZone;
  const today = todayInZone(timeZone);

  // EPUB % ↔ place needs the spine lengths; the library list doesn't carry them.
  const needsSpine = !isPdf && !book.spineCharCounts;
  const detail = useQuery({
    queryKey: ["book-detail", book.id],
    queryFn: async () => (await api<{ book: Book }>(`/books/${book.id}`)).book,
    enabled: needsSpine,
    staleTime: 5 * 60_000,
  });
  const spineCharCounts = book.spineCharCounts ?? detail.data?.spineCharCounts ?? null;
  const totalChars = book.totalChars ?? detail.data?.totalChars ?? null;

  const current = currentPosition && isPdfPosition(currentPosition) === isPdf ? currentPosition : null;
  const defaultPage = current && isPdfPosition(current) ? String(current.page) : "1";
  const currentPercent =
    current && !isPdfPosition(current) && spineCharCounts
      ? percentFromPosition({ position: current, totalPages: null, spineCharCounts, totalChars })
      : null;
  const defaultPercent =
    currentPercent !== null
      ? String(Math.min(100, Math.ceil(currentPercent * 10) / 10))
      : String(Math.round(book.percentComplete ?? 0));

  // null = untouched: follow the default as it becomes known.
  const [page, setPage] = useState<string | null>(null);
  const [percent, setPercent] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [moveBack, setMoveBack] = useState(false);
  const [saving, setSaving] = useState(false);

  const pageValue = page ?? defaultPage;
  const percentValue = percent ?? defaultPercent;
  const dateValue = date ?? today;

  const logged: ProgressPosition | null = (() => {
    if (isPdf) {
      const n = Number(pageValue);
      return pageValue !== "" && Number.isInteger(n) && n >= 1 ? { page: n } : null;
    }
    const n = Number(percentValue);
    if (percentValue === "" || !Number.isFinite(n) || !spineCharCounts) {
      return null;
    }
    return epubPercentToPosition(n, spineCharCounts, totalChars);
  })();
  const loggedBehind = Boolean(current && logged && isPositionBehind(logged, current));
  const movingBack = loggedBehind && moveBack;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      const shared = {
        minutes: minutes ? Number(minutes) : null,
        note: note.trim() || null,
        date: dateValue,
        moveCurrentBack: movingBack,
      };
      const body = isPdf
        ? { page: Number(pageValue), ...shared }
        : { percent: Number(percentValue), ...shared };
      // The server must compare the log against where the reader is now, not the last save (D091).
      await beforeLog?.();
      const result = await api<OfflineLogResult>(`/books/${book.id}/offline-log`, {
        method: "POST",
        body,
        idempotencyKey: newIdempotencyKey(),
      });
      const { progress } = result;
      queryClient.setQueryData<Array<Book>>(queryKeys.books, (books) =>
        books?.map((b) =>
          b.id === book.id
            ? {
                ...b,
                percentComplete: progress.percentComplete,
                currentPosition: progress.currentPosition,
                progressUpdatedAt: progress.updatedAt,
              }
            : b,
        ),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.books });
      invalidateActivityAfterProgress(queryClient);
      onLogged?.(result, { moveCurrentBack: shared.moveCurrentBack });
      const what = shared.minutes ? `Logged ${shared.minutes} min of reading` : "Reading logged";
      toast.success(
        result.movedCurrent
          ? `${what}. Your place is now ${placeLabel({ ...book, spineCharCounts: spineCharCounts ?? [], totalChars }, progress.currentPosition)}.`
          : `${what}. Your place stays where it was.`,
      );
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the log. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const behindLabel = isPdf ? `page ${pageValue}` : `${percentValue}%`;

  return (
    <form onSubmit={submit} aria-busy={saving}>
      <DialogHeader>
        <DialogTitle>Log reading</DialogTitle>
        <DialogDescription>
          Read a paper copy or somewhere outside this app? Add it here to keep your place and
          reading time complete.
        </DialogDescription>
      </DialogHeader>

      <div className="mt-4 grid gap-4">
        {isPdf ? (
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-page`}>
              Page you reached{book.totalPages ? ` (of ${book.totalPages})` : ""}
            </Label>
            <Input
              id={`${ids}-page`}
              name="page"
              type="number"
              inputMode="numeric"
              min={1}
              max={book.totalPages ?? undefined}
              step={1}
              required
              value={pageValue}
              onChange={(e) => setPage(e.target.value)}
            />
          </div>
        ) : (
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-percent`}>Percent of the book you reached</Label>
            <Input
              id={`${ids}-percent`}
              name="percent"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step={0.1}
              required
              value={percentValue}
              onChange={(e) => setPercent(e.target.value)}
            />
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-date`}>Date read</Label>
            <Input
              id={`${ids}-date`}
              name="date"
              type="date"
              max={today}
              required
              value={dateValue}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${ids}-minutes`}>Minutes read (optional)</Label>
            <Input
              id={`${ids}-minutes`}
              name="minutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_MINUTES}
              step={1}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${ids}-note`}>Note (optional)</Label>
          <Input
            id={`${ids}-note`}
            name="note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
          />
        </div>
        {loggedBehind ? (
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              checked={moveBack}
              onCheckedChange={(v) => setMoveBack(v === true)}
              className="mt-0.5"
            />
            <span>Also move my reading position back to {behindLabel}</span>
          </label>
        ) : null}
      </div>

      <DialogFooter className="mt-6">
        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || (needsSpine && detail.isPending)}>
          {saving ? "Saving…" : "Save log"}
        </Button>
      </DialogFooter>
    </form>
  );
}
