"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Pencil, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Book } from "@/lib/api";
import { activitySettingsKey, initializeAccountTimezone } from "@/lib/activity-queries";
import type { ActivitySettings } from "@/lib/activity-queries";
import { SubmissionKeys } from "@/lib/idempotency";
import {
  applyLogResult,
  startOfflineTimer,
  useOfflineLogs,
  useOfflineTimer,
} from "@/lib/offline-reading";
import type { OfflineLogEntry } from "@/lib/offline-reading";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";
import {
  epubPercentToPosition,
  isPdfPosition,
  isPositionBehind,
  percentFromPosition,
  positionFromUnknown,
} from "@/lib/progress";
import { cn } from "@/lib/utils";
import { errorText, isSignedOutError, readerApi } from "./reader-api";
import "@/components/offline/offline.css";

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
  /** Minutes from the offline timer. Closing the dialog keeps the timer running. */
  timedMinutes?: number;
  onDiscardTimer?: () => void;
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

/** Calendar arithmetic on `YYYY-MM-DD`, free of local time. */
function dayBefore(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

function formatDay(date: string, today: string): string {
  if (date === today) {
    return "Today";
  }
  if (date === dayBefore(today)) {
    return "Yesterday";
  }
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(new Date(`${date}T00:00:00Z`));
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`;
}

const SOFT_FIELD =
  "rounded-[16px] bg-r5-muted px-4 text-[16px] text-r5-fg outline-none placeholder:text-r5-fg-muted focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] sm:text-[14px]";
const TEXT_LINK =
  "min-h-11 rounded-full px-2 sm:min-h-9 text-[13px] font-medium text-r5-accent hover:underline hover:underline-offset-4 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

function Chip({ active, ...props }: React.ComponentProps<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "min-h-11 rounded-full px-3.5 sm:min-h-10 text-[13px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
        active ? "bg-r5-accent text-r5-on-accent" : "bg-r5-muted text-r5-fg hover:bg-r5-border/70",
      )}
      {...props}
    />
  );
}

/**
 * Log reading done on a paper copy or anywhere outside this app (D007, D021, D091, D114).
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
  timedMinutes,
  onDiscardTimer,
}: Props) {
  const [view, setView] = useState<"log" | "past">("log");
  const [editing, setEditing] = useState<OfflineLogEntry | null>(null);
  // Outlives closing the sheet, so logging the same thing again after a failure can't count twice.
  const [keys] = useState(() => new SubmissionKeys());
  const logs = useOfflineLogs(book.id, open);
  // The reader keeps its own live place, so timers and past logs are managed outside it.
  const insideReader = readerTheme !== undefined;
  const settings = useQuery({
    queryKey: activitySettingsKey,
    queryFn: () => readerApi<ActivitySettings>("/activity/settings"),
    staleTime: 60_000,
    enabled: open,
  });
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  // Account timezone decides which calendar day the minutes count on (D109).
  const today = todayInZone(settings.data?.readingTimezone || browserZone);
  const fullBook: Book = { ...book, paperPages: logs.data?.paperPages ?? book.paperPages };
  const logCount = logs.data?.logs.length ?? 0;

  function close() {
    onOpenChange(false);
    setView("log");
    setEditing(null);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto overscroll-contain rounded-[24px]! p-5 sm:max-w-[420px] sm:p-6"
        data-reader-theme={readerTheme}
        // Focus the sheet, not the number, so phones don't open the keyboard over it
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {/* Content unmounts when closed, so every open starts from fresh defaults. */}
        {view === "past" && !editing ? (
          <PastLogs
            book={fullBook}
            today={today}
            logs={logs.data?.logs ?? []}
            onBack={() => setView("log")}
            onEdit={setEditing}
          />
        ) : (
          <LogReadingForm
            key={editing?.id ?? "new"}
            book={fullBook}
            today={today}
            editing={editing}
            currentPosition={
              currentPosition === undefined
                ? positionFromUnknown(book.currentPosition)
                : currentPosition
            }
            timedMinutes={timedMinutes}
            onDiscardTimer={
              onDiscardTimer
                ? () => {
                    onDiscardTimer();
                    close();
                  }
                : undefined
            }
            onDone={editing ? () => setEditing(null) : close}
            keys={keys}
            beforeLog={beforeLog}
            onLogged={onLogged}
            canTime={!insideReader && timedMinutes === undefined}
            pastCount={insideReader ? 0 : logCount}
            onShowPast={() => setView("past")}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PastLogs({
  book,
  today,
  logs,
  onBack,
  onEdit,
}: {
  book: Book;
  today: string;
  logs: Array<OfflineLogEntry>;
  onBack: () => void;
  onEdit: (log: OfflineLogEntry) => void;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function remove(log: OfflineLogEntry) {
    setDeleting(true);
    try {
      const { progress } = await readerApi<{ progress: ProgressPayload | null }>(
        `/books/${book.id}/offline-logs/${log.id}`,
        { method: "DELETE" },
      );
      applyLogResult(queryClient, book.id, progress);
      setConfirming(null);
      toast.success("Log deleted.");
    } catch (error) {
      toast.error(errorText(error, "Couldn't delete the log. Try again."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <DialogHeader>
        <DialogTitle>Past logs</DialogTitle>
        <DialogDescription className="line-clamp-2 break-words">{book.title}</DialogDescription>
      </DialogHeader>
      {logs.length === 0 ? (
        <p className="mt-6 text-r5-fg-muted">No logs for this book yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-r5-border">
          {logs.map((log) => {
            const place = logPlace(log);
            const detail = [
              formatDay(log.date, today),
              log.minutes ? formatMinutes(log.minutes) : null,
            ]
              .filter(Boolean)
              .join(", ");
            return (
              <li key={log.id} className="flex min-h-16 items-center gap-1 py-2">
                {confirming === log.id ? (
                  <>
                    <p className="min-w-0 flex-1 text-[14px]">Delete this log?</p>
                    <Button
                      variant="ghost"
                      size="md"
                      className="rounded-full!"
                      disabled={deleting}
                      onClick={() => setConfirming(null)}
                    >
                      Keep
                    </Button>
                    <Button
                      variant="danger"
                      size="md"
                      className="rounded-full!"
                      disabled={deleting}
                      onClick={() => void remove(log)}
                    >
                      Delete
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium">{place}</p>
                      <p className="text-[13px] text-r5-fg-muted">{detail}</p>
                      {log.note ? (
                        <p className="mt-0.5 line-clamp-2 text-[13px] break-words">{log.note}</p>
                      ) : null}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11 rounded-full!"
                      aria-label={`Edit ${place}, ${detail}`}
                      onClick={() => onEdit(log)}
                    >
                      <Pencil strokeWidth={1.75} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11 rounded-full! hover:text-r5-danger"
                      aria-label={`Delete ${place}, ${detail}`}
                      onClick={() => setConfirming(log.id)}
                    >
                      <Trash2 strokeWidth={1.75} />
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="ghost" size="md" className="mt-3 rounded-full!" onClick={onBack}>
        <ArrowLeft strokeWidth={1.75} /> Back
      </Button>
    </div>
  );
}

function logPlace(log: OfflineLogEntry): string {
  const page = log.paperPage ?? log.page;
  return page === null ? `${Math.round(log.percent * 10) / 10}%` : `Page ${page}`;
}

/** page = this PDF's pages · percent = EPUB share · paper = the owner's printed copy (D114) */
type PlaceMode = "page" | "percent" | "paper";

function LogReadingForm({
  book,
  today,
  editing,
  currentPosition,
  timedMinutes,
  onDiscardTimer,
  onDone,
  keys,
  beforeLog,
  onLogged,
  canTime,
  pastCount,
  onShowPast,
}: {
  book: Book;
  today: string;
  editing: OfflineLogEntry | null;
  currentPosition: ProgressPosition | null;
  timedMinutes?: number;
  onDiscardTimer?: () => void;
  onDone: () => void;
  keys: SubmissionKeys;
  beforeLog?: Props["beforeLog"];
  onLogged?: Props["onLogged"];
  canTime: boolean;
  pastCount: number;
  onShowPast: () => void;
}) {
  const queryClient = useQueryClient();
  const ids = useId();
  const isPdf = book.format === "pdf";
  const timer = useOfflineTimer();
  useEffect(() => {
    void initializeAccountTimezone(queryClient);
  }, [queryClient]);

  // EPUB % ↔ place needs the spine lengths; the library list doesn't carry them.
  const needsSpine = !isPdf && !book.spineCharCounts;
  const detail = useQuery({
    queryKey: ["book-detail", book.id],
    queryFn: async () => (await readerApi<{ book: Book }>(`/books/${book.id}`)).book,
    enabled: needsSpine,
    staleTime: 5 * 60_000,
  });
  const spineCharCounts = book.spineCharCounts ?? detail.data?.spineCharCounts ?? null;
  const totalChars = book.totalChars ?? detail.data?.totalChars ?? null;

  // null = untouched: follow the default as it becomes known.
  const [chosenMode, setMode] = useState<PlaceMode | null>(
    editing ? (editing.paperPage ? "paper" : editing.page ? "page" : "percent") : null,
  );
  const [chosenPaperPages, setPaperPages] = useState<number | null>(null);
  const [askPaperPages, setAskPaperPages] = useState(false);
  const [place, setPlace] = useState<string | null>(
    editing ? String(editing.paperPage ?? editing.page ?? editing.percent) : null,
  );
  const [minutes, setMinutes] = useState(String(editing?.minutes ?? timedMinutes ?? ""));
  const [otherTime, setOtherTime] = useState(false);
  const [date, setDate] = useState<string | null>(editing?.date ?? null);
  const [pickDay, setPickDay] = useState(false);
  const [note, setNote] = useState(editing?.note ?? "");
  const [showNote, setShowNote] = useState(Boolean(editing?.note));
  const [moveBack, setMoveBack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const pathname = usePathname();

  const paperPages = chosenPaperPages ?? book.paperPages ?? null;
  const canUsePaper = !isPdf || Boolean(book.totalPages);
  const mode: PlaceMode =
    chosenMode ?? (isPdf ? (paperPages && canUsePaper ? "paper" : "page") : "paper");
  const settingUp = mode === "paper" && (askPaperPages || !paperPages);

  const current = currentPosition && isPdfPosition(currentPosition) === isPdf ? currentPosition : null;
  const currentPercent = !current
    ? null
    : isPdfPosition(current)
      ? book.totalPages
        ? (current.page / book.totalPages) * 100
        : null
      : spineCharCounts
        ? percentFromPosition({ position: current, totalPages: null, spineCharCounts, totalChars })
        : null;

  const max = mode === "page" ? book.totalPages : mode === "paper" ? paperPages : 100;
  const min = mode === "percent" ? 0 : 1;
  const defaultPlace = String(
    mode === "page"
      ? current && isPdfPosition(current)
        ? current.page
        : 1
      : mode === "paper"
        ? Math.max(1, Math.round(((currentPercent ?? book.percentComplete ?? 0) / 100) * (paperPages ?? 1)))
        : currentPercent !== null
          ? Math.min(100, Math.ceil(currentPercent * 10) / 10)
          : Math.round(book.percentComplete ?? 0),
  );
  const placeValue = place ?? defaultPlace;
  const placeNumber = Number(placeValue);
  const placeValid =
    placeValue !== "" &&
    Number.isFinite(placeNumber) &&
    placeNumber >= min &&
    (max === null || placeNumber <= max) &&
    (mode === "percent" || Number.isInteger(placeNumber));
  const dateValue = date ?? today;
  const yesterday = dayBefore(today);
  const minutesNumber = Number(minutes);
  const minutesValid =
    minutes === "" ||
    (Number.isInteger(minutesNumber) && minutesNumber >= 1 && minutesNumber <= MAX_MINUTES);

  const logged: ProgressPosition | null = (() => {
    if (!placeValid) {
      return null;
    }
    if (mode === "page") {
      return { page: placeNumber };
    }
    const share = mode === "paper" ? placeNumber / (paperPages ?? 1) : placeNumber / 100;
    if (isPdf) {
      return { page: Math.max(1, Math.round(share * (book.totalPages ?? 1))) };
    }
    return spineCharCounts ? epubPercentToPosition(share * 100, spineCharCounts, totalChars) : null;
  })();
  const loggedBehind = Boolean(
    !editing && current && logged && placeValue !== defaultPlace && isPositionBehind(logged, current),
  );
  const movingBack = loggedBehind && moveBack;

  function switchMode(next: PlaceMode) {
    setMode(next);
    setPlace(null);
    setAskPaperPages(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !placeValid || !minutesValid) {
      return;
    }
    setSaving(true);
    setSignedOut(false);
    try {
      const shared = {
        minutes: minutes ? minutesNumber : null,
        note: note.trim() || null,
        date: dateValue,
      };
      const where =
        mode === "page"
          ? { page: placeNumber }
          : mode === "percent"
            ? { percent: placeNumber }
            : { paperPage: placeNumber, paperPages };
      const savedPages = mode === "paper" ? (paperPages ?? undefined) : undefined;
      const label = mode === "percent" ? `${placeNumber}%` : `page ${placeNumber}`;

      if (editing) {
        const { progress } = await readerApi<{ progress: ProgressPayload | null }>(
          `/books/${book.id}/offline-logs/${editing.id}`,
          { method: "PATCH", body: { ...where, ...shared } },
        );
        applyLogResult(queryClient, book.id, progress, savedPages);
        toast.success("Log updated.");
        onDone();
        return;
      }

      // The server must compare the log against where the reader is now, not the last save (D091).
      await beforeLog?.();
      const body = { ...where, ...shared, moveCurrentBack: movingBack };
      const result = await keys.send(body, (idempotencyKey) =>
        readerApi<OfflineLogResult>(`/books/${book.id}/offline-log`, {
          method: "POST",
          body,
          idempotencyKey,
        }),
      );
      applyLogResult(queryClient, book.id, result.progress, savedPages);
      const what = shared.minutes
        ? `Logged ${shared.minutes} min of reading`
        : "Reading logged";
      toast.success(
        result.movedCurrent
          ? `${what}. Your place is now ${label}.`
          : `${what}. Your place stays where it was.`,
      );
      onDone();
      onLogged?.(result, { moveCurrentBack: movingBack });
    } catch (error) {
      setSignedOut(isSignedOutError(error));
      toast.error(errorText(error, "Couldn't save the log. Try again."));
    } finally {
      setSaving(false);
    }
  }

  function startTimer() {
    if (!startOfflineTimer(book.id)) {
      toast.error("This browser blocks saved data, so the timer can't run. Log the time instead.");
      return;
    }
    onDone();
  }

  const header = (
    <DialogHeader>
      <DialogTitle>{editing ? "Edit log" : "Log reading"}</DialogTitle>
      <DialogDescription className="line-clamp-2 break-words">{book.title}</DialogDescription>
    </DialogHeader>
  );

  if (settingUp) {
    return (
      <div>
        {header}
        <PaperPagesStep
          initial={paperPages}
          onSave={(pages) => {
            setPaperPages(pages);
            switchMode("paper");
          }}
          skipLabel={isPdf ? "Use the PDF's page numbers" : "I don't know, use percent"}
          onSkip={() => switchMode(isPdf ? "page" : "percent")}
        />
      </div>
    );
  }

  const placeName = mode === "percent" ? "Percent you reached" : "Page you reached";
  const fill =
    max && placeValid ? `${Math.round(((placeNumber - min) / Math.max(1, max - min)) * 100)}%` : "0%";
  const behindLabel = mode === "percent" ? `${placeValue}%` : `page ${placeValue}`;
  const presetTime = ["15", "30", "45", "60"].includes(minutes) && !otherTime;
  const customTime = otherTime || (minutes !== "" && !presetTime);

  return (
    <form onSubmit={submit} aria-busy={saving} noValidate>
      {header}

      <div className="mt-5 text-center">
        <p className="text-[14px] font-medium">Where did you stop?</p>
        <div className="mt-1 flex items-baseline justify-center">
          <input
            id={`${ids}-place`}
            name="place"
            type="number"
            inputMode={mode === "percent" ? "decimal" : "numeric"}
            aria-label={placeName}
            aria-invalid={!placeValid}
            min={min}
            max={max ?? undefined}
            step={mode === "percent" ? 0.1 : 1}
            value={placeValue}
            onChange={(e) => setPlace(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="offline-number rounded-[16px] bg-transparent text-center text-[52px] leading-[1.2] font-semibold tracking-[-0.03em] tabular-nums outline-none focus-visible:bg-r5-muted"
            style={{ width: `${Math.max(2, placeValue.length) + 0.8}ch`, maxWidth: "100%" }}
          />
          {mode === "percent" ? <span className="text-[24px] text-r5-fg-muted">%</span> : null}
        </div>
        <p className={cn("text-[13px]", placeValid ? "text-r5-fg-muted" : "text-r5-danger")}>
          {placeValid
            ? mode === "percent"
              ? "of the book"
              : max
                ? `of ${max} ${max === 1 ? "page" : "pages"}${mode === "paper" ? " in your paper copy" : ""}`
                : "page"
            : max
              ? `Choose a number from ${min} to ${max}.`
              : "Enter a page number."}
        </p>
      </div>

      {max ? (
        <input
          type="range"
          aria-label={`${placeName} slider`}
          min={min}
          max={max}
          step={1}
          value={placeValid ? placeNumber : min}
          onChange={(e) => setPlace(e.target.value)}
          className="offline-range mt-3"
          style={{ "--offline-fill": fill } as React.CSSProperties}
        />
      ) : null}

      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        {max ? (
          <Chip active={placeNumber === max} onClick={() => setPlace(String(max))}>
            <span className="inline-flex items-center gap-1.5">
              <Check className="size-4" strokeWidth={2} aria-hidden="true" /> Finished the book
            </span>
          </Chip>
        ) : null}
        {canUsePaper ? (
          <button
            type="button"
            className={TEXT_LINK}
            onClick={() => {
              setMode("paper");
              setPlace(null);
              setAskPaperPages(mode === "paper" || !paperPages);
            }}
          >
            {mode === "paper" ? "Change page count" : "Use my paper book's pages"}
          </button>
        ) : null}
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-[13px] text-r5-fg-muted">How long?</legend>
        <div className="flex flex-wrap gap-1.5">
          {[15, 30, 45, 60].map((value) => {
            const active = presetTime && minutes === String(value);
            return (
              <Chip
                key={value}
                active={active}
                onClick={() => {
                  setOtherTime(false);
                  setMinutes(active ? "" : String(value));
                }}
              >
                {formatMinutes(value)}
              </Chip>
            );
          })}
          <Chip
            active={customTime}
            onClick={() => {
              setOtherTime(!customTime);
              setMinutes("");
            }}
          >
            Other
          </Chip>
        </div>
        {customTime ? (
          <label className="mt-2 flex items-center gap-2 text-[14px]">
            <input
              name="minutes"
              type="number"
              inputMode="numeric"
              aria-label="Minutes read"
              aria-invalid={!minutesValid}
              min={1}
              max={MAX_MINUTES}
              value={minutes}
              onChange={(e) => {
                setOtherTime(true);
                setMinutes(e.target.value);
              }}
              className={cn(SOFT_FIELD, "offline-number h-11 w-24 text-center tabular-nums")}
            />
            minutes
          </label>
        ) : null}
        {minutesValid ? null : (
          <p className="mt-1 text-[13px] text-r5-danger">Use 1 to 1440 minutes, or leave it empty.</p>
        )}
      </fieldset>

      <fieldset className="mt-4">
        <legend className="mb-2 text-[13px] text-r5-fg-muted">When?</legend>
        <div className="flex flex-wrap gap-1.5">
          <Chip
            active={!pickDay && dateValue === today}
            onClick={() => {
              setPickDay(false);
              setDate(null);
            }}
          >
            Today
          </Chip>
          <Chip
            active={!pickDay && dateValue === yesterday}
            onClick={() => {
              setPickDay(false);
              setDate(yesterday);
            }}
          >
            Yesterday
          </Chip>
          <Chip
            active={pickDay || (dateValue !== today && dateValue !== yesterday)}
            onClick={() => setPickDay(true)}
          >
            {!pickDay && dateValue !== today && dateValue !== yesterday
              ? formatDay(dateValue, today)
              : "Pick a day"}
          </Chip>
        </div>
        {pickDay ? (
          <input
            name="date"
            type="date"
            aria-label="Date read"
            max={today}
            value={dateValue}
            onChange={(e) => setDate(e.target.value || null)}
            className={cn(SOFT_FIELD, "mt-2 h-11")}
          />
        ) : null}
      </fieldset>

      {showNote ? (
        <textarea
          name="note"
          aria-label="Note"
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="A thought about what you read"
          className={cn(SOFT_FIELD, "mt-4 block w-full resize-none py-3")}
        />
      ) : (
        <button
          type="button"
          className={cn(TEXT_LINK, "mt-2 -ml-2")}
          onClick={() => setShowNote(true)}
        >
          Add note
        </button>
      )}

      {loggedBehind ? (
        <label className="mt-3 flex min-h-11 items-center gap-3 text-[14px]">
          <Checkbox
            checked={moveBack}
            onCheckedChange={(v) => setMoveBack(v === true)}
          />
          <span>Also move my reading position back to {behindLabel}</span>
        </label>
      ) : null}

      {signedOut ? (
        <p role="alert" className="mt-3 text-[14px] text-r5-danger">
          You&apos;ve been signed out.{" "}
          <Link
            href={`/sign-in?next=${encodeURIComponent(pathname)}`}
            className="font-medium underline underline-offset-4"
          >
            Sign in
          </Link>{" "}
          to save this log.
        </p>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="mt-4 h-auto min-h-11 w-full rounded-full! whitespace-normal"
        disabled={saving || !placeValid || !minutesValid || (needsSpine && detail.isPending)}
      >
        {saving ? "Saving…" : editing ? "Save changes" : "Save log"}
      </Button>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3">
        {editing ? (
          <button type="button" className={TEXT_LINK} onClick={onDone}>
            Cancel
          </button>
        ) : null}
        {onDiscardTimer ? (
          <>
            <button type="button" className={TEXT_LINK} onClick={onDone}>
              Keep reading
            </button>
            <button type="button" className={cn(TEXT_LINK, "text-r5-danger")} onClick={onDiscardTimer}>
              Discard timer
            </button>
          </>
        ) : null}
        {canTime && !editing && !timer ? (
          <button
            type="button"
            className={cn(TEXT_LINK, "inline-flex items-center gap-1.5")}
            onClick={startTimer}
          >
            <Timer className="size-4" strokeWidth={1.75} aria-hidden="true" /> Start a timer
          </button>
        ) : null}
        {!editing && pastCount > 0 ? (
          <button type="button" className={TEXT_LINK} onClick={onShowPast}>
            Past logs ({pastCount})
          </button>
        ) : null}
      </div>
    </form>
  );
}

function PaperPagesStep({
  initial,
  onSave,
  skipLabel,
  onSkip,
}: {
  initial: number | null;
  onSave: (pages: number) => void;
  skipLabel: string;
  onSkip: () => void;
}) {
  const [value, setValue] = useState(initial ? String(initial) : "");
  const pages = Number(value);
  const valid = value !== "" && Number.isInteger(pages) && pages >= 1 && pages <= 20_000;

  return (
    <form
      className="mt-5 grid justify-items-center text-center"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) {
          onSave(pages);
        }
      }}
    >
      <p className="text-[14px] font-medium">How many pages does your paper copy have?</p>
      <p className="mt-1 max-w-[34ch] text-[13px] text-r5-fg-muted">
        You only do this once. Then you log with the page numbers printed in your book.
      </p>
      <input
        type="number"
        inputMode="numeric"
        aria-label="Pages in your paper copy"
        min={1}
        max={20_000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="312"
        className={cn(
          SOFT_FIELD,
          "offline-number mt-4 h-16 w-36 rounded-[20px] text-center text-[28px] font-semibold tabular-nums sm:text-[28px]",
        )}
      />
      <Button type="submit" size="lg" className="mt-5 w-full rounded-full!" disabled={!valid}>
        Continue
      </Button>
      <button type="button" className={cn(TEXT_LINK, "mt-1")} onClick={onSkip}>
        {skipLabel}
      </button>
    </form>
  );
}
