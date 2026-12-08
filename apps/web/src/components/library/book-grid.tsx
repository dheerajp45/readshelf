"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Download, MoreHorizontal, NotebookPen, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { BookCover } from "@/components/library/book-cover";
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

type Props = { books: Array<Book>; onUpload: () => void; canUpload: boolean };

export function BookGrid({ books, onUpload, canUpload }: Props) {
  const [editing, setEditing] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState<Book | null>(null);
  const [logging, setLogging] = useState<Book | null>(null);

  if (books.length === 0) {
    return (
      <div className="grid items-center gap-10 rounded-lg border border-dashed px-6 py-12 sm:grid-cols-[180px_1fr] sm:px-10">
        <div className="mx-auto w-32 sm:w-full" aria-hidden>
          <BookCover seed="empty-shelf" title="Your first book" author="Goes here" />
        </div>
        <div className="max-w-md">
          <h2 className="font-serif text-xl font-medium">Your shelf is empty</h2>
          <p className="mt-2 text-muted-foreground">
            Upload a PDF or EPUB you own (up to 50 MB). We read the page count from the file, so your
            progress is always measured against the real book.
          </p>
          <Button className="mt-6" onClick={onUpload} disabled={!canUpload}>
            <Upload /> Upload your first book
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:grid-cols-4">
        {books.map((book) => (
          <li key={book.id} className="group min-w-0">
            <Link
              href={`/read/${book.id}`}
              className="block rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <BookCover seed={book.id} title={book.title} author={book.author} format={book.format} />
            </Link>
            <div className="mt-3 flex items-start gap-1">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/read/${book.id}`}
                  className="line-clamp-2 font-serif leading-snug hover:underline"
                  title={book.title}
                >
                  {book.title}
                </Link>
                <p className="mt-1 truncate text-[13px] text-muted-foreground">{describe(book)}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {Math.round(book.percentComplete ?? 0)}% read
                </p>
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
        <Button variant="ghost" size="icon-sm" aria-label={`Options for ${book.title}`} className="-mr-1.5 shrink-0">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild>
          <Link href={`/read/${book.id}`}>
            <BookOpen /> Open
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
