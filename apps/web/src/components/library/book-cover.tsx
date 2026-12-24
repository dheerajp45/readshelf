"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Book } from "@/lib/api";
import { hashToIndex } from "@/lib/format";
import { getCoverUrl, queryKeys } from "@/lib/queries";
import { cn } from "@/lib/utils";

const COVER_TINTS = ["tint-blue", "tint-green", "tint-yellow", "tint-pink"] as const;

type BookCoverProps = {
  book: Pick<Book, "id" | "title" | "author" | "hasCover">;
  /** Compact thumbnail (list view / small preview). */
  size?: "thumb" | "preview" | "grid";
  className?: string;
};

/**
 * Round 5 book cover: typographic tint by default, lazily upgrading to the
 * extracted EPUB cover image when `book.hasCover` is true.
 */
export function BookCover({ book, size = "grid", className }: BookCoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(
    () => typeof window !== "undefined" && typeof IntersectionObserver === "undefined",
  );
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const shouldObserve = Boolean(book.hasCover) && !inView;

  useEffect(() => {
    if (!shouldObserve) {
      return;
    }
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldObserve]);

  const coverQuery = useQuery({
    queryKey: queryKeys.coverUrl(book.id),
    queryFn: () => getCoverUrl(book.id),
    enabled: Boolean(book.hasCover) && inView,
    staleTime: 4 * 60 * 1000,
    retry: false,
  });

  const url = coverQuery.data?.url ?? null;
  const showImage = Boolean(url) && failedUrl !== url;
  const imageLoaded = Boolean(url) && loadedUrl === url;
  const tint = COVER_TINTS[hashToIndex(book.id, COVER_TINTS.length)];

  return (
    <div
      ref={containerRef}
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

      {showImage ? (
        // Short-lived presigned S3 URLs cannot go through Next.js image optimization.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url!}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedUrl(url)}
          onError={() => setFailedUrl(url)}
          className={cn(
            "r5-cover-img",
            imageLoaded ? "opacity-100" : "opacity-0",
          )}
        />
      ) : null}
    </div>
  );
}
