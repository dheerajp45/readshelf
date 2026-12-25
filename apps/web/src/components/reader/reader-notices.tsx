"use client";

import Link from "next/link";
import { BookOpen, CircleAlert, LogIn, RefreshCw, WifiOff, X } from "lucide-react";
import { R5Banner, useIsOnline } from "@/components/library/library-ui";
import { Button } from "@/components/ui/button";
import { useSaveState } from "@/hooks/use-progress-saver";
import type { OtherDeviceBanner } from "@/hooks/use-sync-poll";
import { signInHref, useSignedOut } from "./reader-api";
import { describePlace } from "./reader-place";
import type { ReaderBook } from "./reader-place";
import { useReaderPlace } from "./reader-place-store";
import type { ReaderPlaceStore } from "./reader-place-store";
import type { PlaceSaveQueue } from "./reader-save-queue";

function CurrentPlace({
  book,
  place,
  queue,
}: {
  book: ReaderBook;
  place: ReaderPlaceStore;
  queue: PlaceSaveQueue;
}) {
  const { label } = describePlace(book, useReaderPlace(place), useSaveState(queue).lastSaved);
  return <span className="font-mono">{label}</span>;
}

export function ReaderNotices({
  book,
  place,
  queue,
  displayError,
  onRetryDisplay,
  banner,
  onMoveThere,
  onDismissBanner,
  noText,
}: {
  book: ReaderBook;
  place: ReaderPlaceStore;
  queue: PlaceSaveQueue;
  displayError: boolean;
  onRetryDisplay: () => void;
  banner: OtherDeviceBanner | null;
  onMoveThere: (banner: OtherDeviceBanner) => void;
  onDismissBanner: () => void;
  /** This PDF page is a picture. */
  noText: boolean;
}) {
  const isOnline = useIsOnline();
  const signedOut = useSignedOut();
  return (
    <>
      {signedOut ? (
        <div className="reader-banner-slot">
          <R5Banner
            role="alert"
            tone="warning"
            icon={<LogIn strokeWidth={1.75} />}
            action={
              <Button variant="outline" size="sm" asChild>
                <Link href={signInHref(book.id)}>Sign in</Link>
              </Button>
            }
          >
            You&apos;ve been signed out. Your place is kept in this browser and saves when you sign
            in.
          </R5Banner>
        </div>
      ) : !isOnline ? (
        <div className="reader-banner-slot">
          <R5Banner role="status" tone="warning" icon={<WifiOff strokeWidth={1.75} />}>
            You&apos;re offline. Keep reading: your place saves when you&apos;re back online.
          </R5Banner>
        </div>
      ) : null}
      {displayError && !signedOut ? (
        <div className="reader-banner-slot">
          <R5Banner
            role="alert"
            tone="danger"
            icon={<CircleAlert strokeWidth={1.75} />}
            action={
              <Button variant="outline" size="sm" onClick={onRetryDisplay}>
                <RefreshCw />
                Try again
              </Button>
            }
          >
            Couldn&apos;t save this book&apos;s display settings.
          </R5Banner>
        </div>
      ) : null}
      {banner ? (
        <div
          className="reader-banner-slot"
          role="region"
          aria-label="Newer progress from another device"
        >
          <R5Banner
            tone="accent"
            icon={<BookOpen strokeWidth={1.75} />}
            action={
              <div className="reader-banner-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onMoveThere(banner)}
                >
                  Move there
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Dismiss sync notice"
                  onClick={onDismissBanner}
                >
                  <X />
                </Button>
              </div>
            }
          >
            Newer progress on {banner.deviceLabel}:{" "}
            <strong className="font-mono font-semibold">{banner.label}</strong>. You&apos;re at{" "}
            <CurrentPlace book={book} place={place} queue={queue} />.
          </R5Banner>
        </div>
      ) : null}
      {noText ? (
        <div className="reader-banner-slot is-note" role="note">
          <R5Banner tone="info" icon={<CircleAlert strokeWidth={1.75} />}>
            This page has no selectable text. Search can still find text on other pages; page
            bookmarks and notes remain available.
          </R5Banner>
        </div>
      ) : null}
    </>
  );
}
