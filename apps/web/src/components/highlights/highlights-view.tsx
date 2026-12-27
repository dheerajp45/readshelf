"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  ChevronsUpDown,
  Copy,
  Highlighter,
  LibraryBig,
  RefreshCw,
  SearchX,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { SectionSearch, useSectionSearch } from "@/components/app-shell/section-search";
import {
  ColorDot,
  FOCUS_RING,
  FavouriteButton,
  HighlightSource,
  HighlightText,
} from "@/components/highlights/highlight-parts";
import { ActivityBanner, ActivityEmptyState } from "@/components/home/activity-sections";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { HighlightColor } from "@/lib/api";
import { copyText } from "@/lib/copy-text";
import { HIGHLIGHT_LABEL, HIGHLIGHT_ORDER } from "@/lib/highlight-colors";
import {
  openInBookHref,
  useCardAction,
  useHighlightBooks,
  useHighlightList,
  useReviewFrequency,
} from "@/lib/highlight-queries";
import type { HighlightBook, HighlightItem } from "@/lib/highlight-queries";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";

const SEARCH_DEBOUNCE_MS = 250;
/** Same limit as the API. */
const SEARCH_MAX_LENGTH = 200;

function useDebounced(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

const count = (amount: number, word: string) =>
  `${amount.toLocaleString()} ${amount === 1 ? word : `${word}s`}`;

/** Every highlight from every book (D125). */
export function HighlightsView() {
  const { query, setQuery } = useSectionSearch();
  const search = useDebounced(query.trim().slice(0, SEARCH_MAX_LENGTH));
  const [color, setColor] = useState<HighlightColor | null>(null);
  const [chosenBook, setChosenBook] = useState<string | null>(null);
  const [favourite, setFavourite] = useState(false);

  const books = useHighlightBooks();
  // The last highlight of the chosen book may have been deleted in the reader
  const book = books.data?.find(({ id }) => id === chosenBook) ?? null;
  const bookId = books.data ? (book?.id ?? null) : chosenBook;
  const list = useHighlightList({ search, color, bookId, favourite });

  const rows = list.data?.pages.flatMap((page) => page.highlights) ?? [];
  const filtered = Boolean(search || color || bookId || favourite);
  const noHighlights = !filtered && list.isSuccess && !list.isPlaceholderData && rows.length === 0;

  function clearFilters() {
    setQuery("");
    setColor(null);
    setChosenBook(null);
    setFavourite(false);
  }

  return (
    <div className="grid min-w-0 gap-6">
      <header>
        <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-r5-fg">
          Highlights
        </h1>
        {books.data ? (
          <p className="mt-1.5 text-[14px] text-r5-fg-muted tabular-nums">
            {books.data.length === 0
              ? "Every passage you mark, in one place."
              : `${count(
                  books.data.reduce((sum, { highlightCount }) => sum + highlightCount, 0),
                  "highlight",
                )} in ${count(books.data.length, "book")}, newest first`}
          </p>
        ) : books.isError ? (
          <p className="mt-1.5 text-[14px] text-r5-fg-muted">Newest first</p>
        ) : (
          <Skeleton className="mt-2.5 h-3.5 w-[220px]" aria-hidden="true" />
        )}
      </header>

      {noHighlights ? (
        <ActivityEmptyState
          iconTone="accent"
          icon={<Highlighter strokeWidth={1.75} />}
          title="No highlights yet"
          description="While reading, select a sentence and choose a colour. It will be waiting for you here."
          className="py-12"
          action={
            <Button size="lg" asChild>
              <Link href="/library">
                <LibraryBig strokeWidth={1.75} />
                Open library
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3">
            <SectionSearch variant="page" className="lg:hidden" />
            <Filters
              color={color}
              onColor={setColor}
              favourite={favourite}
              onFavourite={setFavourite}
              books={books.data ?? []}
              bookId={bookId}
              onBook={setChosenBook}
            />
            {book ? <BookFrequencyNote book={book} /> : null}
          </div>

          <p role="status" className="sr-only">
            {list.data && !list.isPlaceholderData
              ? `Showing ${count(rows.length, "highlight")}${list.hasNextPage ? ", with more to load" : ""}`
              : ""}
          </p>

          {list.data ? (
            rows.length > 0 ? (
              <HighlightRows list={list} rows={rows} />
            ) : (
              <ActivityEmptyState
                icon={<SearchX strokeWidth={1.75} />}
                title="No highlights match"
                description="Try fewer words, or another colour or book."
                className="py-12"
                action={
                  <Button type="button" variant="outline" size="lg" onClick={clearFilters}>
                    <X strokeWidth={1.75} />
                    Clear search and filters
                  </Button>
                }
              />
            )
          ) : list.isError ? (
            <ActivityBanner
              tone="danger"
              role="alert"
              icon={<AlertCircle strokeWidth={1.75} />}
              action={<TryAgain onClick={() => void list.refetch()} />}
            >
              Couldn&apos;t load your highlights. {list.error.message}
            </ActivityBanner>
          ) : (
            <RowsSkeleton />
          )}
        </>
      )}
    </div>
  );
}

function TryAgain({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="min-h-11 sm:min-h-8"
      onClick={onClick}
    >
      <RefreshCw strokeWidth={1.75} />
      Try again
    </Button>
  );
}

const CHIP = cn(
  "inline-flex h-11 items-center gap-2 rounded-r5-pill border px-3.5 text-[14px] font-medium transition-colors duration-150 lg:h-9 lg:px-3 lg:text-[13px]",
  FOCUS_RING,
);
const chipState = (on: boolean) =>
  on
    ? cn(SELECTED_CONTROL, "border-transparent")
    : "border-r5-border bg-r5-surface text-r5-fg hover:bg-r5-muted";

function Filters({
  color,
  onColor,
  favourite,
  onFavourite,
  books,
  bookId,
  onBook,
}: {
  color: HighlightColor | null;
  onColor: (color: HighlightColor | null) => void;
  favourite: boolean;
  onFavourite: (on: boolean) => void;
  books: Array<HighlightBook>;
  bookId: string | null;
  onBook: (id: string | null) => void;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row-reverse lg:items-center lg:justify-between">
      <div className="relative lg:w-[260px]">
        <label className="sr-only" htmlFor="highlights-book">
          Book
        </label>
        <select
          id="highlights-book"
          value={bookId ?? ""}
          onChange={(event) => onBook(event.target.value || null)}
          className="h-11 w-full appearance-none truncate rounded-r5-md border border-r5-border-strong bg-r5-surface pr-9 pl-3 text-[16px] text-r5-fg shadow-r5-control transition-colors duration-150 focus-visible:border-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none lg:h-9 lg:text-[14px]"
        >
          <option value="">All books</option>
          {books.map(({ id, title, highlightCount }) => (
            <option key={id} value={id}>
              {title} ({highlightCount})
            </option>
          ))}
        </select>
        <ChevronsUpDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-r5-fg-muted"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </div>

      <div role="group" aria-label="Show only" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={favourite}
          onClick={() => onFavourite(!favourite)}
          className={cn(CHIP, chipState(favourite))}
        >
          <Star
            className={cn("size-4", favourite && "fill-current")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          Favourites
        </button>
        {HIGHLIGHT_ORDER.map((option) => {
          const on = color === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => onColor(on ? null : option)}
              className={cn(CHIP, chipState(on))}
            >
              <ColorDot color={option} />
              {HIGHLIGHT_LABEL[option]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The way back from "Less" and "Never": those books may never come up on Home again. */
function BookFrequencyNote({ book }: { book: HighlightBook }) {
  const changeFrequency = useReviewFrequency();
  if (book.reviewFrequency === "normal") {
    return null;
  }
  return (
    <ActivityBanner
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 sm:min-h-8"
          onClick={() =>
            changeFrequency.mutate({
              bookId: book.id,
              frequency: "normal",
              previous: book.reviewFrequency,
            })
          }
        >
          Show as usual
        </Button>
      }
    >
      {book.reviewFrequency === "never"
        ? "You chose never to see this book in Today's highlights."
        : "You chose to see this book less often in Today's highlights."}
    </ActivityBanner>
  );
}

function HighlightRows({
  list,
  rows,
}: {
  list: ReturnType<typeof useHighlightList>;
  rows: Array<HighlightItem>;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const cardAction = useCardAction();

  async function loadMore() {
    const before = rows.length;
    const result = await list.fetchNextPage();
    if (!result.isError) {
      // Reading goes on at the first new row, also when the button is gone
      requestAnimationFrame(() => {
        const row = listRef.current?.children[before];
        if (row instanceof HTMLElement) {
          row.focus({ preventScroll: true });
        }
      });
    }
  }

  async function copy(text: string) {
    if (await copyText(text)) {
      toast.success("Copied");
    } else {
      toast.error("Couldn't copy. Select the text and copy it yourself.");
    }
  }

  return (
    <div className="grid gap-6">
      <ul
        ref={listRef}
        aria-label="Your highlights"
        aria-busy={list.isPlaceholderData}
        className={cn(
          "divide-y divide-r5-border border-y border-r5-border transition-opacity duration-150",
          list.isPlaceholderData && "opacity-60",
        )}
      >
        {rows.map((row) => (
          <li key={row.id} tabIndex={-1} className="py-4 outline-none">
            <div className="max-w-[720px]">
              <HighlightText
                highlight={row}
                footer={(showAll) => (
                  <>
                    {showAll ? <div className="-ml-3">{showAll}</div> : null}
                    <div className={showAll ? "mt-1" : "mt-3"}>
                      <HighlightSource highlight={row} />
                    </div>
                    <div className="mt-1 -ml-3 flex flex-wrap items-center">
                      <Button variant="ghost" className="h-11 px-3 text-r5-accent sm:h-9" asChild>
                        <Link href={openInBookHref(row)}>
                          <BookOpen strokeWidth={1.75} />
                          Open in book
                        </Link>
                      </Button>
                      <FavouriteButton
                        variant="ghost"
                        className="h-11 px-3 sm:h-9"
                        favourite={row.favourite}
                        onClick={() =>
                          cardAction.mutate({
                            id: row.id,
                            action: row.favourite ? "unfavourite" : "favourite",
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-11 px-3 sm:h-9"
                        onClick={() => void copy(row.textSnapshot)}
                      >
                        <Copy strokeWidth={1.75} />
                        Copy
                      </Button>
                    </div>
                  </>
                )}
              />
            </div>
          </li>
        ))}
      </ul>

      {list.isFetchNextPageError ? (
        <ActivityBanner
          tone="danger"
          role="alert"
          icon={<AlertCircle strokeWidth={1.75} />}
          action={<TryAgain onClick={() => void loadMore()} />}
        >
          Couldn&apos;t load more highlights. {list.error?.message}
        </ActivityBanner>
      ) : list.hasNextPage && !list.isPlaceholderData ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full sm:w-auto sm:justify-self-center"
          disabled={list.isFetchingNextPage}
          onClick={() => void loadMore()}
        >
          {list.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}

function RowsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading your highlights"
      className="divide-y divide-r5-border border-y border-r5-border"
    >
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="grid max-w-[720px] gap-3 py-5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="mt-1 h-3.5 w-1/2" />
          <Skeleton className="h-8 w-64" />
        </div>
      ))}
    </div>
  );
}
