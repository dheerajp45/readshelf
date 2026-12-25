"use client";

import { useDeferredValue, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  BookOpen,
  Check,
  CircleAlert,
  Grid2X2,
  Info,
  List,
  RefreshCw,
  Search,
  Upload,
  WifiOff,
} from "lucide-react";
import { SectionSearch, useSectionSearch } from "@/components/app-shell/section-search";
import { BookGrid } from "@/components/library/book-grid";
import { R5Banner, useIsMobile, useIsOnline } from "@/components/library/library-ui";
import { UploadDialog } from "@/components/library/upload-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type { Book } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { useBooks, useMe } from "@/lib/queries";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";
import "./library.css";

type FilterKey = "all" | "reading" | "not-started" | "finished";
type SortKey = "last-read" | "title" | "author" | "recently-added";

const SORT_OPTIONS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: "last-read", label: "Last read" },
  { value: "title", label: "Title" },
  { value: "author", label: "Author" },
  { value: "recently-added", label: "Recently added" },
];

const SORT_STORAGE_KEY = "readshelf:library-sort";
const sortListeners = new Set<() => void>();
/** Holds the choice for this visit when the browser blocks storage. */
let unsavedSort: SortKey | null = null;

function subscribeSort(listener: () => void) {
  sortListeners.add(listener);
  return () => {
    sortListeners.delete(listener);
  };
}

function readSort(): SortKey {
  if (unsavedSort) {
    return unsavedSort;
  }
  try {
    const stored = localStorage.getItem(SORT_STORAGE_KEY);
    return SORT_OPTIONS.find((option) => option.value === stored)?.value ?? "last-read";
  } catch {
    return "last-read";
  }
}

function setSort(value: string) {
  const next = SORT_OPTIONS.find((option) => option.value === value)?.value;
  if (!next) {
    return;
  }
  try {
    localStorage.setItem(SORT_STORAGE_KEY, next);
    unsavedSort = null;
  } catch {
    unsavedSort = next;
  }
  sortListeners.forEach((listener) => listener());
}

function getStatusBucket(book: Book): Exclude<FilterKey, "all"> {
  const percent = book.percentComplete ?? 0;
  if (percent >= 100) {
    return "finished";
  }
  if (percent > 0) {
    return "reading";
  }
  return "not-started";
}

function compareBooks(a: Book, b: Book, sort: SortKey): number {
  if (sort === "title") {
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  }
  if (sort === "author") {
    const aAuthor = a.author?.trim() ?? "";
    const bAuthor = b.author?.trim() ?? "";
    if (Boolean(aAuthor) !== Boolean(bAuthor)) {
      return aAuthor ? -1 : 1;
    }
    const diff = aAuthor.localeCompare(bAuthor, undefined, { sensitivity: "base" });
    return diff !== 0 ? diff : a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
  }
  if (sort === "recently-added") {
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  }
  // Default: Last read (progressUpdatedAt desc, nulls last, tie-break createdAt desc)
  const aTime = a.progressUpdatedAt ? Date.parse(a.progressUpdatedAt) : 0;
  const bTime = b.progressUpdatedAt ? Date.parse(b.progressUpdatedAt) : 0;
  if (aTime !== bTime) {
    return bTime - aTime;
  }
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export function LibraryView() {
  const isOnline = useIsOnline();
  const isMobile = useIsMobile();
  const me = useMe();
  const books = useBooks();

  const [uploadOpen, setUploadOpen] = useState(false);
  const { query: search, setQuery: setSearch } = useSectionSearch();
  const [filter, setFilter] = useState<FilterKey>("all");
  const sort = useSyncExternalStore(subscribeSort, readSort, (): SortKey => "last-read");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const library = me.data?.library;
  const verified = me.data?.user.emailVerified ?? false;
  const full = Boolean(library && library.usedBytes >= library.quotaBytes);
  const canUpload = Boolean(library && verified && library.uploadsEnabled && !full && isOnline);
  const allBooks = useMemo(() => books.data ?? [], [books.data]);
  const hasBooks = allBooks.length > 0;
  // Typing stays quick on a big shelf: the list catches up right after the input.
  const query = useDeferredValue(search).trim().toLocaleLowerCase();

  const counts = useMemo(() => {
    let reading = 0;
    let notStarted = 0;
    let finished = 0;
    for (const book of allBooks) {
      const bucket = getStatusBucket(book);
      if (bucket === "reading") {
        reading++;
      } else if (bucket === "not-started") {
        notStarted++;
      } else {
        finished++;
      }
    }
    return { all: allBooks.length, reading, notStarted, finished };
  }, [allBooks]);

  const filterTabs: ReadonlyArray<{ value: FilterKey; label: string; count: number }> = [
    { value: "all", label: "All", count: counts.all },
    { value: "reading", label: "Reading", count: counts.reading },
    { value: "not-started", label: "Not started", count: counts.notStarted },
    { value: "finished", label: "Finished", count: counts.finished },
  ];

  const filtered = useMemo(() => {
    return allBooks
      .filter((book) => (filter === "all" ? true : getStatusBucket(book) === filter))
      .filter((book) =>
        query ? `${book.title} ${book.author ?? ""}`.toLocaleLowerCase().includes(query) : true,
      )
      .toSorted((a, b) => compareBooks(a, b, sort));
  }, [allBooks, filter, query, sort]);

  const currentSortLabel = SORT_OPTIONS.find((opt) => opt.value === sort)?.label ?? "Last read";

  return (
    <div className="library-page">
      {!isOnline ? (
        <R5Banner
          role="status"
          tone="warning"
          icon={<WifiOff strokeWidth={1.75} />}
          className="mb-6"
        >
          You&apos;re offline. Reading and saving progress need an internet connection.
        </R5Banner>
      ) : null}

      <header className="flex items-start justify-between gap-4 sm:items-center">
        <div className="min-w-0">
          <h1 className="font-sans text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-r5-fg">
            Library
          </h1>
          {library ? (
            <p className="mt-1.5 text-[14px] text-r5-fg-muted tabular-nums">
              {library.bookCount} {library.bookCount === 1 ? "book" : "books"} ·{" "}
              {formatBytes(library.usedBytes)} of {formatBytes(library.quotaBytes)} used
            </p>
          ) : (
            <Skeleton className="mt-2.5 h-3.5 w-[220px]" aria-hidden="true" />
          )}
        </div>

        <Button
          size={isMobile ? "lg" : "md"}
          onClick={() => setUploadOpen(true)}
          disabled={!canUpload}
          className="shrink-0"
        >
          <Upload strokeWidth={1.75} /> Upload book
        </Button>
      </header>

      <SectionSearch variant="page" className="mt-6 lg:hidden" />
      <p role="status" className="sr-only">
        {query && books.data
          ? `${filtered.length} ${filtered.length === 1 ? "book" : "books"} found`
          : ""}
      </p>

      {me.isError ? (
        <R5Banner
          role="alert"
          tone="danger"
          icon={<CircleAlert strokeWidth={1.75} />}
          className="mt-5"
          action={
            <Button
              variant="outline"
              size="sm"
              className="max-md:h-11"
              onClick={() => void me.refetch()}
            >
              <RefreshCw strokeWidth={1.75} /> Try again
            </Button>
          }
        >
          Storage information could not be loaded.
        </R5Banner>
      ) : null}

      {library && !verified ? (
        <p className="mt-4 flex items-center gap-2 text-[14px] text-r5-fg-muted">
          <Info className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            To upload books,{" "}
            <Link
              href="/settings/account"
              className="font-medium text-r5-accent underline underline-offset-4 max-md:-my-3 max-md:inline-block max-md:py-3"
            >
              connect Google in Settings
            </Link>
            .
          </span>
        </p>
      ) : null}

      {library && !library.uploadsEnabled ? (
        <p className="mt-4 flex items-center gap-2 text-[14px] text-r5-fg-muted">
          <Info className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          Uploads are temporarily unavailable. You can still read books on your shelf.
        </p>
      ) : null}

      {full ? (
        <R5Banner
          role="status"
          tone="danger"
          icon={<CircleAlert strokeWidth={1.75} />}
          className="mt-5"
        >
          Your library storage is full. Delete a book you no longer need to make room.
        </R5Banner>
      ) : null}

      {books.isPending ? (
        <LibraryLoading />
      ) : books.isError ? (
        <div role="alert" className="mx-auto mt-16 max-w-md text-center lg:mt-24">
          <span
            aria-hidden="true"
            className="mx-auto flex size-12 items-center justify-center rounded-full bg-r5-danger-soft text-r5-danger"
          >
            <CircleAlert className="size-5" strokeWidth={1.75} />
          </span>
          <h2 className="mt-4 text-[16px] font-semibold text-r5-fg">
            Your library didn&apos;t load.
          </h2>
          <p className="mt-2 text-[14px] text-r5-fg-muted">{books.error.message}</p>
          <Button
            variant="outline"
            size={isMobile ? "lg" : "md"}
            className="mt-6"
            onClick={() => void books.refetch()}
          >
            <RefreshCw strokeWidth={1.75} /> Try again
          </Button>
        </div>
      ) : !hasBooks ? (
        <BookGrid
          books={[]}
          view={view}
          onUpload={() => setUploadOpen(true)}
          canUpload={canUpload}
        />
      ) : (
        <>
          {/* Toolbar row */}
          <div className="mt-6 flex flex-col gap-3 lg:mt-10 lg:flex-row lg:items-center">
            {/* Desktop segmented filter tabs */}
            <div
              role="tablist"
              aria-label="Filter books"
              className="hidden items-center gap-0.5 rounded-[9px] bg-r5-muted p-[3px] md:inline-flex md:self-start lg:self-auto"
            >
              {filterTabs.map((tab) => {
                const active = filter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.value)}
                    className={cn(
                      "inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-150",
                      "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                      active ? SELECTED_CONTROL : "text-r5-fg-muted hover:text-r5-fg",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "text-[12px] tabular-nums",
                        active ? "text-r5-accent-ink" : "text-r5-fg-muted",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Mobile horizontal chip filters (44px touch target) */}
            <div
              role="tablist"
              aria-label="Filter books"
              className="library-chip-row -mx-4 flex items-center gap-2 overflow-x-auto px-4 md:hidden"
            >
              {filterTabs.map((tab) => {
                const active = filter === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.value)}
                    className={cn(
                      "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-r5-pill border px-3 text-[13px] font-medium whitespace-nowrap transition-colors duration-150",
                      "after:absolute after:-inset-y-1.5 after:inset-x-0",
                      "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                      active
                        ? "border-r5-fg bg-r5-fg text-r5-surface"
                        : "border-r5-border bg-r5-surface text-r5-fg-muted",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "text-[12px] tabular-nums",
                        active ? "opacity-75" : "text-r5-fg-muted",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden flex-1 lg:block" />

            {/* Sort + view toggle */}
            <div className="flex items-center justify-between gap-2 lg:justify-end">
              {isMobile ? (
                <Sheet open={sortSheetOpen} onOpenChange={setSortSheetOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="lg" aria-label={`Sort by ${currentSortLabel}`}>
                      <ArrowUpDown strokeWidth={1.75} />
                      {currentSortLabel}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" showCloseButton={false} className="gap-0 px-2 pt-0">
                    <SheetHeader className="px-3 pt-4 pb-3 text-left">
                      <SheetTitle className="text-[16px]">Sort books</SheetTitle>
                      <SheetDescription>Choose the order for your shelf.</SheetDescription>
                    </SheetHeader>
                    <div className="flex flex-col pb-2">
                      {SORT_OPTIONS.map((option) => {
                        const selected = sort === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setSort(option.value);
                              setSortSheetOpen(false);
                            }}
                            className={cn(
                              "flex min-h-11 items-center justify-between rounded-r5-md px-3 text-left text-[15px] font-medium transition-colors duration-150 active:bg-r5-muted",
                              selected ? SELECTED_CONTROL : "text-r5-fg-muted",
                            )}
                          >
                            <span>{option.label}</span>
                            {selected ? (
                              <Check className="size-4" strokeWidth={2} aria-hidden="true" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </SheetContent>
                </Sheet>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="md" aria-label={`Sort by ${currentSortLabel}`}>
                      <ArrowUpDown strokeWidth={1.75} />
                      {currentSortLabel}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
                      {SORT_OPTIONS.map((option) => (
                        <DropdownMenuRadioItem
                          key={option.value}
                          value={option.value}
                          className="data-[state=checked]:bg-r5-accent-soft data-[state=checked]:font-medium data-[state=checked]:text-r5-accent-ink"
                        >
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              <div
                role="group"
                aria-label="Shelf layout"
                className="inline-flex shrink-0 items-center gap-0.5 rounded-[9px] bg-r5-muted p-[3px]"
              >
                {(
                  [
                    { value: "grid", label: "Grid", Icon: Grid2X2 },
                    { value: "list", label: "List", Icon: List },
                  ] as const
                ).map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={label}
                    aria-pressed={view === value}
                    onClick={() => setView(value)}
                    className={cn(
                      "inline-flex size-8 items-center justify-center rounded-[7px] transition-colors duration-150 max-md:size-11",
                      "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                      view === value ? SELECTED_CONTROL : "text-r5-fg-muted hover:text-r5-fg",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <section aria-label={query ? "Search results" : "Shelf"} className="mt-6">
            {query && filtered.length > 0 ? (
              <div className="mt-8 mb-6 flex items-baseline gap-2.5">
                <h2 className="text-[16px] font-semibold text-r5-fg">Search results</h2>
                <p className="text-[13px] text-r5-fg-muted tabular-nums">
                  {filtered.length} {filtered.length === 1 ? "title" : "titles"}
                </p>
              </div>
            ) : null}

            {query && filtered.length === 0 ? (
              <div className="mx-auto mt-16 max-w-md text-center lg:mt-24">
                <span
                  aria-hidden="true"
                  className="mx-auto flex size-12 items-center justify-center rounded-full bg-r5-muted text-r5-fg-muted"
                >
                  <Search className="size-5" strokeWidth={1.75} />
                </span>
                <h2 className="mt-4 text-[16px] font-semibold text-r5-fg break-words">
                  No books match &ldquo;{search.trim()}&rdquo;
                </h2>
                <p className="mt-2 text-[14px] text-r5-fg-muted">
                  Check the spelling, or search by another title or author.
                </p>
                <Button
                  variant="outline"
                  size={isMobile ? "lg" : "md"}
                  className="mt-6"
                  onClick={() => setSearch("")}
                >
                  Clear search
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="mx-auto mt-16 max-w-md text-center lg:mt-24">
                <span
                  aria-hidden="true"
                  className="mx-auto flex size-12 items-center justify-center rounded-full bg-r5-muted text-r5-fg-muted"
                >
                  <BookOpen className="size-5" strokeWidth={1.75} />
                </span>
                <h2 className="mt-4 text-[16px] font-semibold text-r5-fg">
                  {filter === "reading"
                    ? "No books in progress"
                    : filter === "finished"
                      ? "No finished books yet"
                      : "Every book has been started"}
                </h2>
                <p className="mt-2 text-[14px] text-r5-fg-muted">
                  Try another filter or view all books.
                </p>
                <Button
                  variant="outline"
                  size={isMobile ? "lg" : "md"}
                  className="mt-6"
                  onClick={() => setFilter("all")}
                >
                  Show all books
                </Button>
              </div>
            ) : (
              <BookGrid
                books={filtered}
                view={view}
                onUpload={() => setUploadOpen(true)}
                canUpload={canUpload}
              />
            )}
          </section>
        </>
      )}

      {library ? (
        <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} library={library} />
      ) : null}
    </div>
  );
}

const SKELETON_WIDTHS = [
  ["w-[80%]", "w-[50%]"],
  ["w-[90%]", "w-[60%]"],
  ["w-[60%]", "w-[40%]"],
  ["w-[85%]", "w-[55%]"],
  ["w-[70%]", "w-[45%]"],
  ["w-[75%]", "w-[50%]"],
] as const;

function LibraryLoading() {
  return (
    <div role="status" aria-label="Loading books" aria-busy="true">
      <Skeleton className="mt-6 h-11 w-full rounded-r5-md lg:mt-10 lg:h-9 lg:w-[320px]" />
      <div className="library-grid mt-6" aria-hidden="true">
        {SKELETON_WIDTHS.map(([titleW, authorW], index) => (
          <div key={index}>
            <Skeleton className="aspect-[2/3] w-full rounded-r5-sm" />
            <Skeleton className={cn("mt-3 h-3", titleW)} />
            <Skeleton className={cn("mt-2 h-3", authorW)} />
          </div>
        ))}
      </div>
    </div>
  );
}
