"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, CircleAlert, LogIn, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BookLoad } from "@/hooks/use-open-book";
import { signInHref } from "./reader-api";
import { ReaderLoadingSkeleton } from "./reader-loading-skeleton";
import type { ReaderBook } from "./reader-place";

export function BackToLibrary() {
  return (
    <>
      <Button variant="ghost" size="sm" className="reader-back" asChild>
        <Link href="/library" aria-label="Back to Library">
          <ArrowLeft />
          <span className="reader-back-label">Back to library</span>
        </Link>
      </Button>
      <span className="reader-topbar-divider" aria-hidden="true" />
    </>
  );
}

function StateHeader({ book, children }: { book: ReaderBook | null; children: ReactNode }) {
  return (
    <header className="reader-topbar">
      <div className="reader-topbar-left">
        <BackToLibrary />
        <div className="reader-title-block">
          {book ? (
            <div className="reader-title-row">
              <h1 className="reader-title">{book.title}</h1>
              {book.author ? <span className="reader-author">{book.author}</span> : null}
            </div>
          ) : null}
          {children}
        </div>
      </div>
    </header>
  );
}

export function ReaderErrorPage({
  bookId,
  load,
  onRetry,
}: {
  bookId: string;
  load: Extract<BookLoad, { phase: "error" }>;
  onRetry: () => void;
}) {
  const { book, message, signedOut, cancelled } = load;
  const title = signedOut
    ? "You've been signed out"
    : cancelled
      ? "Download cancelled"
      : "This book didn't open";
  return (
    <div className="reader-shell">
      <StateHeader book={book}>{null}</StateHeader>
      <div className="reader-state-page">
        <div className="reader-state-box" role="alert">
          <span className="reader-state-icon" aria-hidden="true">
            <CircleAlert />
          </span>
          <h2>{title}</h2>
          <p>
            {signedOut
              ? "Sign in to open this book where you left it."
              : cancelled
                ? "Start again when you're ready. Your place, notes and highlights are safe."
                : `${message} Your notes and highlights are safe.`}
          </p>
          <div className="reader-state-actions">
            <Button variant="outline" asChild>
              <Link href="/library">Back to library</Link>
            </Button>
            {signedOut ? (
              <Button asChild>
                <Link href={signInHref(bookId)}>
                  <LogIn />
                  Sign in
                </Link>
              </Button>
            ) : (
              <Button onClick={onRetry}>
                <RefreshCw />
                Try again
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReaderLoadingPage({
  load,
  onCancel,
}: {
  load: Extract<BookLoad, { phase: "loading" }>;
  onCancel: () => void;
}) {
  const { book, loaded, total } = load;
  return (
    <div className="reader-shell">
      <StateHeader book={book}>
        {book ? null : <span className="reader-loading-bar" aria-hidden="true" />}
        <p className="reader-meta">
          <span className="reader-location">Preparing your place</span>
        </p>
      </StateHeader>
      <ReaderLoadingSkeleton
        title={book ? "Opening book…" : "Fetching your book"}
        detail={book ? "Downloading the book and your place." : "Getting the file from your library."}
        download={{ loaded, total }}
        onCancel={onCancel}
      />
    </div>
  );
}
