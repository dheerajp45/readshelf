"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, BookOpen, Check, RefreshCw, Undo2, X } from "lucide-react";
import { BookFrequencyMenu } from "@/components/highlights/book-frequency-menu";
import {
  FOCUS_RING,
  FavouriteButton,
  HighlightSource,
  HighlightText,
} from "@/components/highlights/highlight-parts";
import { ActivityBanner } from "@/components/home/activity-sections";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  openInBookHref,
  useCardAction,
  useDailyReview,
  useReviewFrequency,
  waitingCards,
} from "@/lib/highlight-queries";
import type { DailyReview, ReviewCard, ReviewFrequency } from "@/lib/highlight-queries";
import { cn } from "@/lib/utils";

const CARD = "rounded-r5-lg border border-r5-border bg-r5-surface p-4 sm:p-5";

/** Today's highlights (D123): one card at a time, on Home. */
export function TodayHighlights() {
  const review = useDailyReview();

  return (
    <section aria-labelledby="home-review-heading" className="grid min-w-0 content-start gap-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="home-review-heading"
          className="text-[16px] font-semibold tracking-[-0.015em] text-r5-fg"
        >
          Today&apos;s highlights
        </h2>
        {review.data?.hasHighlights ? (
          <Link
            href="/highlights"
            className={cn(
              "inline-flex min-h-11 items-center gap-1 rounded-r5-sm text-[13px] font-medium text-r5-fg-muted hover:text-r5-fg sm:min-h-0",
              FOCUS_RING,
            )}
          >
            All highlights
            <ArrowRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {review.data ? (
        <Review review={review.data} />
      ) : review.isError ? (
        <ActivityBanner
          tone="danger"
          role="alert"
          icon={<AlertCircle strokeWidth={1.75} />}
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 sm:min-h-8"
              onClick={() => void review.refetch()}
            >
              <RefreshCw strokeWidth={1.75} />
              Try again
            </Button>
          }
        >
          Couldn&apos;t load today&apos;s highlights. {review.error.message}
        </ActivityBanner>
      ) : (
        <ReviewSkeleton />
      )}
    </section>
  );
}

function ReviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading today's highlights" className={CARD}>
      <Skeleton className="h-4 w-12" />
      <div className="mt-6 grid min-h-[164px] content-start gap-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <Skeleton className="h-4 w-1/2" />
      <div className="mt-14 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-11" />
        ))}
      </div>
    </div>
  );
}

type Undo = { message: string; run: () => void };

function Review({ review }: { review: DailyReview }) {
  const cardAction = useCardAction();
  const changeFrequency = useReviewFrequency();
  const [undo, setUndo] = useState<Undo | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  /** The pressed button may disappear; keyboard focus then moves to the card. */
  const moveFocus = useRef(false);

  const waiting = waitingCards(review);
  const card = waiting[0];
  const cardId = card?.id;

  useEffect(() => {
    // The undo row and the card can change in separate renders: wait until focus is really lost
    if (moveFocus.current && document.activeElement === document.body) {
      moveFocus.current = false;
      boxRef.current?.focus({ preventScroll: true });
    }
  }, [cardId, undo]);

  function undoWith(message: string, run: () => void) {
    setUndo({
      message,
      run: () => {
        moveFocus.current = true;
        setUndo(null);
        run();
      },
    });
  }

  function keep({ id }: ReviewCard) {
    moveFocus.current = true;
    setUndo(null);
    cardAction.mutate({ id, action: "keep" });
  }

  function discard({ id }: ReviewCard) {
    moveFocus.current = true;
    cardAction.mutate({ id, action: "discard" });
    undoWith("Discarded. It's still in your book.", () =>
      cardAction.mutate({ id, action: "restore" }),
    );
  }

  function setFrequency({ book }: ReviewCard, frequency: ReviewFrequency) {
    const previous = book.reviewFrequency;
    moveFocus.current = true;
    changeFrequency.mutate({ bookId: book.id, frequency, previous });
    undoWith(FREQUENCY_MESSAGE[frequency], () =>
      changeFrequency.mutate({ bookId: book.id, frequency: previous, previous: frequency }),
    );
  }

  if (!review.hasHighlights) {
    return (
      <p className="rounded-r5-lg border border-dashed border-r5-border-strong px-4 py-5 text-[14px] leading-relaxed text-r5-fg-muted">
        Highlights you make while reading show up here, a few each day.
      </p>
    );
  }

  const undoRow = undo ? (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span className="min-w-0 text-[13px] text-r5-fg-muted">{undo.message}</span>
      <Button
        type="button"
        variant="outline"
        className="h-11 shrink-0 sm:h-9"
        onClick={() => undo.run()}
      >
        <Undo2 strokeWidth={1.75} />
        Undo
      </Button>
    </div>
  ) : null;

  if (!card) {
    const nothingPicked = review.pickedCount === 0;
    return (
      <div ref={boxRef} tabIndex={-1} role="status" className={cn(CARD, "grid gap-1 outline-none")}>
        <p className="flex items-center gap-2 text-[15px] font-medium text-r5-fg">
          {nothingPicked ? null : (
            <Check className="size-4 text-r5-success" strokeWidth={1.75} aria-hidden="true" />
          )}
          {nothingPicked ? "Nothing to review today" : "That's today's review"}
        </p>
        <p className="text-[14px] leading-relaxed text-r5-fg-muted">
          {nothingPicked
            ? "Highlights you discarded, and books you chose never to see here, are left out."
            : "More of your highlights will be here tomorrow."}
        </p>
        {undoRow}
      </div>
    );
  }

  const total = review.pickedCount;
  const number = Math.max(1, total - waiting.length + 1);
  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="group"
      aria-label={`Highlight ${number} of ${total}`}
      className={cn(CARD, "pt-2 outline-none sm:pt-3")}
    >
      <div className="flex min-h-11 items-center justify-between">
        <span aria-hidden="true" className="text-[13px] text-r5-fg-muted tabular-nums">
          {number} of {total}
        </span>
        <span className="-mr-3">
          <BookFrequencyMenu book={card.book} onChange={(next) => setFrequency(card, next)} />
        </span>
      </div>

      <div aria-live="polite">
        <HighlightText
          key={card.id}
          highlight={card}
          // Room for a cut passage, so the buttons below stay in place from card to card
          className="min-h-[164px]"
          footer={(showAll) => (
            <>
              <div className="mt-3">
                <HighlightSource highlight={card} />
              </div>
              <div className="flex min-h-11 items-center justify-between gap-2">
                <Link
                  href={openInBookHref(card)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1.5 rounded-r5-sm text-[14px] font-medium text-r5-accent hover:underline hover:underline-offset-4",
                    FOCUS_RING,
                  )}
                >
                  <BookOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Open in book
                </Link>
                <span className="-mr-3">{showAll}</span>
              </div>
            </>
          )}
        />
      </div>

      <div className="mt-2 grid grid-cols-3 gap-2">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="px-2 text-[14px]"
          onClick={() => discard(card)}
        >
          <X strokeWidth={1.75} />
          Discard
        </Button>
        <FavouriteButton
          variant="outline"
          size="lg"
          className="px-2 text-[14px]"
          favourite={card.favourite}
          onClick={() =>
            cardAction.mutate({ id: card.id, action: card.favourite ? "unfavourite" : "favourite" })
          }
        />
        <Button type="button" size="lg" className="px-2 text-[14px]" onClick={() => keep(card)}>
          <Check strokeWidth={1.75} />
          Keep
        </Button>
      </div>

      {/* Always here, so Undo appears without moving anything */}
      <div role="status" className="mt-2">
        {undoRow ?? (
          <p className="flex min-h-11 items-center text-[13px] text-r5-fg-muted">
            Discard only hides it from this review. It stays in your book.
          </p>
        )}
      </div>
    </div>
  );
}

const FREQUENCY_MESSAGE: Record<ReviewFrequency, string> = {
  normal: "This book will come up as usual.",
  less: "This book will come up less often.",
  never: "This book won't come up here again.",
};
