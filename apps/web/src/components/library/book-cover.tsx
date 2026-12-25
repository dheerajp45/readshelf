"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Book } from "@/lib/api";
import { hashToIndex } from "@/lib/format";
import { getCoverUrl, isSameCover, queryKeys } from "@/lib/queries";
import { cn } from "@/lib/utils";

const COVER_TINTS = ["tint-blue", "tint-green", "tint-yellow", "tint-pink"] as const;

/** Reserves the 2:3 box before the picture arrives. CSS decides the final size. */
const IMAGE_SIZE = {
  thumb: { width: 40, height: 60 },
  preview: { width: 80, height: 120 },
  grid: { width: 240, height: 360 },
} as const;

type BookCoverProps = {
  book: Pick<Book, "id" | "title" | "author" | "hasCover"> & { coverUrl?: string | null };
  /** Compact thumbnail (list view / small preview). */
  size?: "thumb" | "preview" | "grid";
  className?: string;
};

/**
 * Round 5 book cover: typographic tint by default, with the cover image on top when
 * `book.hasCover` is true. The link comes with the book list; a fresh one is asked for
 * only when it is missing or has expired.
 */
export function BookCover({ book, size = "grid", className }: BookCoverProps) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const listUrl = (book.hasCover && book.coverUrl) || null;
  const needsFresh = Boolean(book.hasCover) && (!listUrl || failedUrl === listUrl);
  const fresh = useQuery({
    queryKey: queryKeys.coverUrl(book.id),
    queryFn: () => getCoverUrl(book.id),
    enabled: needsFresh,
    // One try per cover: if the new link fails too, the typographic cover stays.
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });

  const latestUrl = needsFresh ? (fresh.data?.url ?? null) : listUrl;
  // Links get a new signature every hour. Keep a picture that is already on screen.
  const url = loadedUrl && latestUrl && isSameCover(loadedUrl, latestUrl) ? loadedUrl : latestUrl;
  const tint = COVER_TINTS[hashToIndex(book.id, COVER_TINTS.length)];

  return (
    <div
      data-cover-tint={tint}
      className={cn(
        "r5-cover",
        size === "thumb" && "r5-cover-thumb",
        size === "preview" && "r5-cover-preview",
        className,
      )}
    >
      <div className="r5-cover-typo" aria-hidden="true">
        <p className="r5-cover-title font-serif">{book.title}</p>
        {size !== "thumb" && book.author ? (
          <p className="r5-cover-author">{book.author}</p>
        ) : null}
      </div>

      {url && failedUrl !== url ? (
        // Short-lived presigned S3 URLs cannot go through Next.js image optimization.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={url}
          // Before src, so the browser knows not to fetch it early
          loading="lazy"
          decoding="async"
          src={url}
          alt=""
          {...IMAGE_SIZE[size]}
          onLoad={() => setLoadedUrl(url)}
          onError={() => setFailedUrl(url)}
          className={cn("r5-cover-img", loadedUrl === url ? "opacity-100" : "opacity-0")}
        />
      ) : null}
    </div>
  );
}
