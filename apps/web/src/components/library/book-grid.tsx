"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  ClockPlus,
  Download,
  MoreVertical,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { BookCover } from "@/components/library/book-cover";
import { DeleteBookDialog } from "@/components/library/delete-book-dialog";
import { EditBookDialog } from "@/components/library/edit-book-dialog";
import {
  formatLastRead,
  formatShortDate,
  R5Badge,
  useIsMobile,
} from "@/components/library/library-ui";
import { LogReadingDialog } from "@/components/reader/log-reading-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { Book } from "@/lib/api";
import { getDownloadUrl } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Props = {
  books: Array<Book>;
  onUpload: () => void;
  canUpload: boolean;
  view?: "grid" | "list";
};

export function BookGrid({ books, onUpload, canUpload, view = "grid" }: Props) {
  const [editing, setEditing] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState<Book | null>(null);
  const [logging, setLogging] = useState<Book | null>(null);

  if (books.length === 0) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center lg:mt-22">
        <div className="library-empty-shelf" aria-hidden="true">
          <span className="library-empty-spine h-14 w-5" />
          <span className="library-empty-spine h-16 w-4" />
          <span className="library-empty-paper-book">
            <span className="library-empty-ribbon" />
          </span>
          <span className="library-empty-spine h-12 w-5" />
        </div>
        <h2 className="mt-7 text-[16px] font-semibold text-r5-fg">Your shelf is empty</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-r5-fg-muted">
          Add your first book to start reading, highlighting passages, and keeping notes across your
          devices.
        </p>
        <Button size="lg" className="mt-6" onClick={onUpload} disabled={!canUpload}>
          <Upload strokeWidth={1.75} /> Upload your first book
        </Button>
        <p className="mt-3 text-[13px] text-r5-fg-muted">PDF or EPUB, up to 50 MB per file</p>
      </div>
    );
  }

  return (
    <>
      {view === "grid" ? (
        <ul aria-label="Books" className="library-grid">
          {books.map((book) => (
            <BookGridItem
              key={book.id}
              book={book}
              onEdit={() => setEditing(book)}
              onDelete={() => setDeleting(book)}
              onLog={() => setLogging(book)}
            />
          ))}
        </ul>
      ) : (
        <div className="overflow-hidden rounded-r5-lg border border-r5-border bg-r5-surface">
          <div
            aria-hidden="true"
            className="hidden h-9 grid-cols-[minmax(0,1fr)_120px_170px_110px_84px] items-center gap-4 px-4 text-[12px] font-medium text-r5-fg-muted md:grid"
          >
            <span>Title</span>
            <span>Format</span>
            <span>Progress</span>
            <span>Last read</span>
            <span />
          </div>
          <ul aria-label="Books" className="divide-y divide-r5-border md:border-t md:border-r5-border">
            {books.map((book) => (
              <BookListItem
                key={book.id}
                book={book}
                onEdit={() => setEditing(book)}
                onDelete={() => setDeleting(book)}
                onLog={() => setLogging(book)}
              />
            ))}
          </ul>
        </div>
      )}

      <EditBookDialog book={editing} onOpenChange={(open) => !open && setEditing(null)} />
      <DeleteBookDialog book={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
      {logging ? (
        <LogReadingDialog
          book={logging}
          open
          onOpenChange={(open) => !open && setLogging(null)}
        />
      ) : null}
    </>
  );
}

function getBookStatus(book: Book) {
  const percent = Math.max(0, Math.min(100, book.percentComplete ?? 0));
  if (percent >= 100) {
    return { kind: "finished" as const, percent: 100 };
  }
  if (percent > 0) {
    return { kind: "reading" as const, percent };
  }
  return { kind: "new" as const, percent: 0 };
}

function formatMeta(book: Book): string {
  if (book.format === "epub") {
    return "EPUB";
  }
  if (book.totalPages) {
    return `PDF · ${book.totalPages} ${book.totalPages === 1 ? "page" : "pages"}`;
  }
  return "PDF";
}

function BookGridItem({
  book,
  onEdit,
  onDelete,
  onLog,
}: {
  book: Book;
  onEdit: () => void;
  onDelete: () => void;
  onLog: () => void;
}) {
  const status = getBookStatus(book);
  const finishedDate = status.kind === "finished" ? formatShortDate(book.progressUpdatedAt) : null;

  return (
    <li className="min-w-0">
      <div className="relative">
      <Link
        href={`/read/${book.id}`}
        aria-label={`Read ${book.title}`}
        className="library-cover-link block rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
      >
        <BookCover book={book} size="grid" />
      </Link>
      <LogButton
        book={book}
        onLog={onLog}
        className="absolute right-2 bottom-2 bg-r5-raised/95 text-r5-fg shadow-r5-raised hover:bg-r5-raised"
      />
      </div>
      <div className="mt-2.5 flex min-w-0 items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3>
            <Link
              href={`/read/${book.id}`}
              className="block truncate rounded-[4px] text-[14px] leading-[1.35] font-medium text-r5-fg hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
              title={book.title}
            >
              {book.title}
            </Link>
          </h3>
          <p className="mt-0.5 truncate text-[13px] leading-[1.35] text-r5-fg-muted">
            {book.author || "Unknown author"}
          </p>
          <div className="mt-1.5 flex h-5 items-center gap-2">
            {status.kind === "reading" ? (
              <>
                <Progress
                  value={status.percent}
                  size="sm"
                  tone="accent"
                  aria-label={`Reading progress for ${book.title}`}
                  className="flex-1"
                />
                <span className="shrink-0 text-[12px] text-r5-fg-muted tabular-nums">
                  {Math.round(status.percent)}%
                </span>
              </>
            ) : status.kind === "finished" ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <R5Badge tone="success" icon={<Check strokeWidth={2} />}>
                  Finished
                </R5Badge>
                {finishedDate ? (
                  <span className="hidden truncate text-[12px] text-r5-fg-muted tabular-nums sm:inline">
                    {finishedDate}
                  </span>
                ) : null}
              </div>
            ) : (
              <R5Badge tone="neutral">Not started</R5Badge>
            )}
          </div>
        </div>
        <BookMenu
          book={book}
          onEdit={onEdit}
          onDelete={onDelete}
          onLog={onLog}
          className="-mt-0.5 -mr-1.5"
        />
      </div>
    </li>
  );
}

function BookListItem({
  book,
  onEdit,
  onDelete,
  onLog,
}: {
  book: Book;
  onEdit: () => void;
  onDelete: () => void;
  onLog: () => void;
}) {
  const status = getBookStatus(book);
  const lastRead = formatLastRead(book.progressUpdatedAt);

  return (
    <li className="min-w-0 px-3 py-3 transition-colors duration-150 hover:bg-r5-muted/35 md:px-4 md:py-2.5">
      <div className="flex min-w-0 items-center gap-3 md:grid md:min-h-12 md:grid-cols-[minmax(0,1fr)_120px_170px_110px_84px] md:gap-4">
        {/* Title + cover thumbnail */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Link
            href={`/read/${book.id}`}
            aria-label={`Read ${book.title}`}
            className="library-cover-link w-10 shrink-0 rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none md:w-8"
          >
            <BookCover book={book} size="thumb" />
          </Link>
          <div className="min-w-0 flex-1">
            <h3>
              <Link
                href={`/read/${book.id}`}
                className="block truncate rounded-[4px] text-[14px] leading-[1.35] font-medium text-r5-fg hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
                title={book.title}
              >
                {book.title}
              </Link>
            </h3>
            <p className="truncate text-[13px] leading-[1.35] text-r5-fg-muted">
              {book.author || "Unknown author"}
            </p>
            {/* Mobile compact metadata row */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 md:hidden">
              <span className="text-[12px] text-r5-fg-muted tabular-nums">{formatMeta(book)}</span>
              {status.kind === "reading" ? (
                <div className="flex items-center gap-1.5">
                  <Progress
                    value={status.percent}
                    size="sm"
                    tone="accent"
                    aria-label={`Reading progress for ${book.title}`}
                    className="w-16"
                  />
                  <span className="text-[12px] text-r5-fg-muted tabular-nums">
                    {Math.round(status.percent)}%
                  </span>
                </div>
              ) : status.kind === "finished" ? (
                <R5Badge tone="success" icon={<Check strokeWidth={2} />}>
                  Finished
                </R5Badge>
              ) : (
                <R5Badge tone="neutral">Not started</R5Badge>
              )}
            </div>
          </div>
        </div>

        {/* Desktop Format */}
        <div className="hidden truncate text-[13px] text-r5-fg-muted tabular-nums md:block">
          {formatMeta(book)}
        </div>

        {/* Desktop Progress */}
        <div className="hidden items-center gap-2.5 md:flex">
          {status.kind === "reading" ? (
            <>
              <Progress
                value={status.percent}
                size="sm"
                tone="accent"
                aria-label={`Reading progress for ${book.title}`}
                className="w-24 shrink-0"
              />
              <span className="text-[12px] text-r5-fg-muted tabular-nums">
                {Math.round(status.percent)}%
              </span>
            </>
          ) : status.kind === "finished" ? (
            <R5Badge tone="success" icon={<Check strokeWidth={2} />}>
              Finished
            </R5Badge>
          ) : (
            <R5Badge tone="neutral">Not started</R5Badge>
          )}
        </div>

        {/* Desktop Last read */}
        <div className="hidden truncate text-[13px] text-r5-fg-muted tabular-nums md:block">
          {lastRead}
        </div>

        {/* More actions */}
        <div className="flex shrink-0 items-center justify-end gap-1">
          <LogButton book={book} onLog={onLog} />
          <BookMenu book={book} onEdit={onEdit} onDelete={onDelete} onLog={onLog} />
        </div>
      </div>
    </li>
  );
}

/** One-tap offline log on every book (D114). */
function LogButton({
  book,
  onLog,
  className,
}: {
  book: Book;
  onLog: () => void;
  className?: string;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Log reading for ${book.title}`}
      title="Log reading"
      onClick={onLog}
      className={cn("size-9 shrink-0 rounded-full! max-md:size-11", className)}
    >
      <ClockPlus strokeWidth={1.75} />
    </Button>
  );
}

const TILE =
  "flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-[18px] px-2 text-[14px] font-medium transition-colors duration-150";

function BookMenu({
  book,
  onEdit,
  onDelete,
  onLog,
  className,
}: {
  book: Book;
  onEdit: () => void;
  onDelete: () => void;
  onLog: () => void;
  className?: string;
}) {
  const isMobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);

  async function download() {
    try {
      const url = await getDownloadUrl(book.id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't get the file.");
    }
  }

  const trigger = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Options for ${book.title}`}
      className={cn(
        "relative size-8 shrink-0 rounded-full! text-r5-fg-muted hover:text-r5-fg max-md:size-11",
        className,
      )}
    >
      <MoreVertical strokeWidth={1.75} />
    </Button>
  );

  if (isMobile) {
    return (
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 px-2 pt-0">
          <SheetHeader className="px-3 pt-4 pb-3 text-left">
            <SheetTitle className="truncate text-[16px]">{book.title}</SheetTitle>
            <SheetDescription className="truncate">
              {book.author || "Unknown author"}
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col px-1 pb-2">
            <div className="mb-2 grid grid-cols-2 gap-2">
            <Link
              href={`/read/${book.id}`}
              onClick={() => setSheetOpen(false)}
              className={cn(TILE, "bg-r5-accent text-r5-on-accent active:bg-r5-accent-hover")}
            >
              <BookOpen className="size-5" strokeWidth={1.75} />
              Read
            </Link>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                onLog();
              }}
              className={cn(TILE, "bg-r5-muted text-r5-fg active:bg-r5-border/70")}
            >
              <ClockPlus className="size-5" strokeWidth={1.75} />
              Log reading
            </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                onEdit();
              }}
              className="flex min-h-12 items-center gap-3 rounded-[16px] px-3 text-left text-[15px] font-medium text-r5-fg transition-colors duration-150 active:bg-r5-muted"
            >
              <Pencil className="size-4 shrink-0 text-r5-fg-muted" strokeWidth={1.75} />
              Edit details
            </button>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                void download();
              }}
              className="flex min-h-12 items-center gap-3 rounded-[16px] px-3 text-left text-[15px] font-medium text-r5-fg transition-colors duration-150 active:bg-r5-muted"
            >
              <Download className="size-4 shrink-0 text-r5-fg-muted" strokeWidth={1.75} />
              Download file
            </button>
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                onDelete();
              }}
              className="flex min-h-12 items-center gap-3 rounded-[16px] px-3 text-left text-[15px] font-medium text-r5-danger transition-colors duration-150 active:bg-r5-danger-soft"
            >
              <Trash2 className="size-4 shrink-0" strokeWidth={1.75} />
              Delete
            </button>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[248px] rounded-[24px] p-2">
        <div className="mb-1.5 grid grid-cols-2 gap-1.5">
          <DropdownMenuItem
            asChild
            className={cn(
              TILE,
              "bg-r5-accent text-r5-on-accent focus:bg-r5-accent-hover focus:text-r5-on-accent",
            )}
          >
            <Link href={`/read/${book.id}`}>
              <BookOpen className="size-5" strokeWidth={1.75} /> Read
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={onLog}
            className={cn(TILE, "bg-r5-muted focus:bg-r5-border/70")}
          >
            <ClockPlus className="size-5" strokeWidth={1.75} /> Log reading
          </DropdownMenuItem>
        </div>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil strokeWidth={1.75} /> Edit details
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void download()}>
          <Download strokeWidth={1.75} /> Download file
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 strokeWidth={1.75} /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
