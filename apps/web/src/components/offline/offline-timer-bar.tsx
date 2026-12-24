"use client";

import { useState } from "react";
import { BookCover } from "@/components/library/book-cover";
import { LogReadingDialog } from "@/components/reader/log-reading-dialog";
import "@/components/library/library.css";
import type { Book } from "@/lib/api";
import {
  clearOfflineTimer,
  formatElapsed,
  timerMinutes,
  useNow,
  useOfflineTimer,
} from "@/lib/offline-reading";
import { useBooks } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** Running offline timer, floating above every app page (D114). Hidden for books not in this library. */
export function OfflineTimerBar({ aboveDock }: { aboveDock: boolean }) {
  const timer = useOfflineTimer();
  const { data: books } = useBooks();
  const book = timer ? books?.find((b) => b.id === timer.bookId) : undefined;
  if (!timer || !book) {
    return null;
  }
  return <RunningTimer key={timer.startedAt} book={book} startedAt={timer.startedAt} aboveDock={aboveDock} />;
}

function RunningTimer({
  book,
  startedAt,
  aboveDock,
}: {
  book: Book;
  startedAt: number;
  aboveDock: boolean;
}) {
  const now = useNow();
  const [minutes, setMinutes] = useState<number | null>(null);

  return (
    <>
      <div aria-hidden="true" className="h-16" />
      <section
        aria-label="Offline reading timer"
        className={cn(
          "fixed left-1/2 z-40 flex w-[min(360px,calc(100vw-24px))] -translate-x-1/2 items-center gap-3 rounded-[22px] border border-r5-border bg-r5-raised p-2 pr-2.5 text-r5-fg shadow-r5-raised lg:bottom-6",
          aboveDock
            ? "bottom-[calc(max(20px,env(safe-area-inset-bottom))+64px)]"
            : "bottom-[max(20px,env(safe-area-inset-bottom))]",
        )}
      >
        <span className="w-8 shrink-0 overflow-hidden rounded-[6px]">
          <BookCover book={book} size="thumb" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] text-r5-fg-muted">{book.title}</p>
          <p role="timer" className="text-[16px] leading-tight font-semibold tabular-nums">
            {formatElapsed(now - startedAt)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMinutes(timerMinutes(startedAt, Date.now()))}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-r5-accent px-4 text-[14px] font-medium text-r5-on-accent transition-colors duration-150 hover:bg-r5-accent-hover focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-current" />
          Stop
        </button>
      </section>
      {minutes === null ? null : (
        <LogReadingDialog
          book={book}
          open
          onOpenChange={(open) => !open && setMinutes(null)}
          timedMinutes={minutes}
          onDiscardTimer={clearOfflineTimer}
          onLogged={clearOfflineTimer}
        />
      )}
    </>
  );
}
