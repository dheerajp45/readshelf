"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Grid2X2, List, RefreshCw, Search, Upload, X } from "lucide-react";
import { BookGrid } from "@/components/library/book-grid";
import { ShelfCover, BookProgress } from "@/components/library/shelf-cover";
import { UploadDialog } from "@/components/library/upload-dialog";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useBooks, useMe } from "@/lib/queries";
import { formatBytes } from "@/lib/format";
import { formatPlaceLabel } from "@/lib/progress";
import "./library.css";

export function LibraryView() {
  const me = useMe();
  const books = useBooks();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const library = me.data?.library;
  const verified = me.data?.user.emailVerified ?? false;
  const full = Boolean(library && library.usedBytes >= library.quotaBytes);
  const canUpload = Boolean(library && verified && library.uploadsEnabled && !full);
  const query = search.trim().toLocaleLowerCase();
  const filtered = (books.data ?? []).filter((book) =>
    `${book.title} ${book.author ?? ""}`.toLocaleLowerCase().includes(query),
  );
  // Use the last server-saved reading position, never the book's metadata edit date.
  const recent = books.data
    ?.filter((book) => book.progressUpdatedAt && book.currentPosition)
    .sort((a, b) => Date.parse(b.progressUpdatedAt!) - Date.parse(a.progressUpdatedAt!))[0];

  return (
    <div className="library-page">
      <header className="flex flex-col justify-between gap-4 pb-6 lg:flex-row lg:items-center">
        <div>
          <h1 className="font-serif text-[30px] leading-tight font-medium tracking-[-0.02em] sm:text-[34px]">
            Library
          </h1>
          {library ? (
            <p className="text-muted-foreground mt-2 text-sm tabular-nums">
              {library.bookCount} {library.bookCount === 1 ? "book" : "books"} ·{" "}
              {formatBytes(library.usedBytes)} of {formatBytes(library.quotaBytes)} used
            </p>
          ) : (
            <div className="bg-muted mt-2 h-4 w-48 rounded" />
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:block">
            <ThemeToggle showLabel className="bg-card rounded-md" />
          </div>
          <Button
            className="h-11 rounded-md px-5"
            onClick={() => setUploadOpen(true)}
            disabled={!canUpload}
          >
            <Upload /> Upload book
          </Button>
        </div>
      </header>

      {me.isError ? (
        <p role="alert" className="text-destructive mb-6 text-sm">
          Storage information could not be loaded.{" "}
          <button type="button" className="min-h-11 underline" onClick={() => me.refetch()}>
            Retry
          </button>
        </p>
      ) : null}
      {library && !verified ? (
        <p className="text-muted-foreground mb-6 text-sm">
          Sign in again with a Google-verified email to upload books.
        </p>
      ) : null}
      {library && !library.uploadsEnabled ? (
        <p className="text-muted-foreground mb-6 text-sm">
          Uploads are temporarily unavailable. You can still read books on your shelf.
        </p>
      ) : null}
      {full ? (
        <p role="status" className="border-border bg-card mb-6 rounded-md border p-4 text-sm">
          Your library storage is full. Delete a book you no longer need to make room.
        </p>
      ) : null}

      <div className="mb-8 flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="library-search" className="sr-only">
            Search books by title or author
          </label>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-3.5 left-3 size-4"
            aria-hidden="true"
          />
          <input
            id="library-search"
            type="search"
            autoComplete="off"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search books by title or author"
            className="border-border bg-card placeholder:text-muted-foreground focus-visible:ring-ring h-11 w-full rounded-md border pr-12 pl-10 text-base outline-none focus-visible:ring-2"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="focus-visible:ring-ring absolute top-0 right-0 flex size-11 items-center justify-center rounded-md focus-visible:ring-2"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <div
          role="group"
          aria-label="Shelf layout"
          className="border-border bg-card flex self-start rounded-md border p-1"
        >
          {(
            [
              { value: "grid", label: "Grid", Icon: Grid2X2 },
              { value: "list", label: "List", Icon: List },
            ] as const
          ).map(({ value, label, Icon }) => (
            <button
              type="button"
              key={value}
              aria-pressed={view === value}
              onClick={() => setView(value)}
              className="text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground focus-visible:ring-ring flex min-h-11 items-center gap-2 rounded px-3 text-sm focus-visible:ring-2"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {!query && recent && !books.isError ? (
        <section
          aria-label="Continue reading"
          className="library-continue border-border bg-card mb-8 rounded-lg border p-4 sm:p-6"
        >
          <div className="flex min-w-0 items-center gap-4">
            <div className="w-14 shrink-0" aria-hidden="true">
              <ShelfCover book={recent} compact />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-xl leading-snug font-medium break-words">
                {recent.title}
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {recent.author || "Unknown author"}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {formatPlaceLabel(recent.currentPosition)}
                {recent.format === "pdf" && recent.totalPages
                  ? ` of ${recent.totalPages}`
                  : ""} · {Math.round(recent.percentComplete ?? 0)}% read
              </p>
              <BookProgress book={recent} className="mt-3 max-w-80" />
            </div>
          </div>
          <Button asChild className="h-11 rounded-md px-5">
            <Link href={`/read/${recent.id}`}>
              Continue reading <ArrowRight />
            </Link>
          </Button>
        </section>
      ) : null}

      <section aria-labelledby="all-books-heading">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id="all-books-heading" className="text-base font-medium">
            {query ? "Search results" : "All books"}
          </h2>
          {books.data ? (
            <p role="status" className="text-muted-foreground text-sm">
              {filtered.length} {filtered.length === 1 ? "title" : "titles"}
            </p>
          ) : null}
        </div>
        {books.isPending ? (
          <GridSkeleton />
        ) : books.isError ? (
          <div role="alert" className="library-state">
            <h3 className="font-serif text-xl">Your library didn&apos;t load.</h3>
            <p className="text-muted-foreground mt-2">{books.error.message}</p>
            <Button variant="outline" className="mt-6 h-11" onClick={() => books.refetch()}>
              <RefreshCw /> Retry
            </Button>
          </div>
        ) : query && filtered.length === 0 ? (
          <div className="library-state">
            <h3 className="font-serif text-xl break-words">
              No books match &ldquo;{search.trim()}&rdquo;
            </h3>
            <p className="text-muted-foreground mt-2">Try another title or author.</p>
            <Button variant="outline" className="mt-6 h-11" onClick={() => setSearch("")}>
              Clear search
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
      {library ? (
        <UploadDialog open={uploadOpen} onOpenChange={setUploadOpen} library={library} />
      ) : null}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="library-grid" role="status" aria-label="Loading books" aria-busy="true">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} aria-hidden="true">
          <div className="bg-muted aspect-[2/3] rounded" />
          <div className="bg-muted mt-3 h-4 w-3/4 rounded" />
          <div className="bg-muted mt-2 h-3 w-1/2 rounded" />
        </div>
      ))}
    </div>
  );
}
