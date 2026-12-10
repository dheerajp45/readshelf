"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Download,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { ShelfCover, BookProgress } from "@/components/library/shelf-cover";
import { DeleteBookDialog } from "@/components/library/delete-book-dialog";
import { EditBookDialog } from "@/components/library/edit-book-dialog";
import { LogReadingDialog } from "@/components/reader/log-reading-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Book } from "@/lib/api";
import { formatBytes, formatDate } from "@/lib/format";
import { getDownloadUrl } from "@/lib/queries";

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
      <div className="library-state">
        <BookOpen className="text-muted-foreground mx-auto size-10" aria-hidden="true" />
        <h3 className="mt-4 font-serif text-[22px] font-medium">Your shelf is empty</h3>
        <p className="text-muted-foreground mt-2">
          Add your first book to start reading, highlighting passages, and keeping notes across your
          devices.
        </p>
        <Button className="mt-6 h-11 rounded-md px-5" onClick={onUpload} disabled={!canUpload}>
          <Upload /> Upload your first book
        </Button>
      </div>
    );
  }

  return (
    <>
      <ul
        aria-label="Books"
        className={
          view === "grid"
            ? "library-grid"
            : "divide-border border-border bg-card divide-y rounded-lg border"
        }
      >
        {books.map((book) => (
          <li
            key={book.id}
            className={view === "grid" ? "min-w-0" : "flex min-w-0 items-center gap-4 p-4"}
          >
            <Link
              href={`/read/${book.id}`}
              aria-label={`Read ${book.title}`}
              className={`library-cover-link focus-visible:ring-ring focus-visible:ring-offset-background block rounded focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none ${view === "list" ? "w-12 shrink-0" : ""}`}
            >
              <ShelfCover book={book} compact={view === "list"} />
            </Link>
            <div
              className={`flex min-w-0 items-start gap-1 ${view === "grid" ? "mt-3" : "flex-1"}`}
            >
              <div className="min-w-0 flex-1">
                <h3>
                  <Link
                    href={`/read/${book.id}`}
                    className="focus-visible:ring-ring line-clamp-2 rounded font-serif text-base leading-snug font-medium break-words hover:underline focus-visible:ring-2 focus-visible:outline-none"
                    title={book.title}
                  >
                    {book.title}
                  </Link>
                </h3>
                <p className="text-muted-foreground mt-1 truncate text-sm">
                  {book.author || "Unknown author"}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {(book.percentComplete ?? 0) >= 100
                    ? "Finished"
                    : (book.percentComplete ?? 0) > 0
                      ? `${Math.round(book.percentComplete!)}% read`
                      : "Not started"}
                </p>
                {view === "list" ? (
                  <>
                    <BookProgress book={book} className="mt-2 max-w-48" />
                    <p className="text-muted-foreground mt-2 hidden text-xs lg:block">
                      {describe(book)}
                    </p>
                  </>
                ) : null}
              </div>
              <BookMenu
                book={book}
                onEdit={() => setEditing(book)}
                onDelete={() => setDeleting(book)}
                onLog={() => setLogging(book)}
              />
            </div>
          </li>
        ))}
      </ul>

      <EditBookDialog book={editing} onOpenChange={(open) => !open && setEditing(null)} />
      <DeleteBookDialog book={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
      {logging ? (
        <LogReadingDialog
          book={logging}
          open
          onOpenChange={(open) => !open && setLogging(null)}
          currentPosition={null}
        />
      ) : null}
    </>
  );
}

function describe(book: Book): string {
  const length =
    book.format === "pdf" && book.totalPages
      ? `${book.totalPages} ${book.totalPages === 1 ? "page" : "pages"}`
      : book.format === "epub"
        ? "EPUB"
        : "PDF";
  return `${length} · ${formatBytes(book.byteSize)} · added ${formatDate(book.createdAt)}`;
}

function BookMenu({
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
  async function download() {
    try {
      const url = await getDownloadUrl(book.id);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't get the file.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Options for ${book.title}`}
          className="-mt-2 -mr-2 size-11 shrink-0 rounded-md"
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="library-menu w-48">
        <DropdownMenuItem asChild>
          <Link href={`/read/${book.id}`}>
            <BookOpen /> Read
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onLog}>
          <NotebookPen /> Log reading
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil /> Edit details
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={download}>
          <Download /> Download file
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
