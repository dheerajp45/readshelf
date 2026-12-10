import type { Book } from "@/lib/api";
import { hashToIndex } from "@/lib/format";
import { cn } from "@/lib/utils";

const PAPER = ["shelf-paper", "shelf-ink", "shelf-stone", "shelf-charcoal", "shelf-gray"];

/** Neutral typographic covers until the product has a real cover-image source. */
export function ShelfCover({ book, compact = false }: { book: Book; compact?: boolean }) {
  return (
    <div
      className={cn(
        "shelf-cover",
        PAPER[hashToIndex(book.id, PAPER.length)],
        compact && "shelf-cover-compact",
      )}
    >
      <div className="my-auto min-w-0">
        {!compact ? <div className="bg-brand-accent mb-3 h-0.5 w-6" aria-hidden="true" /> : null}
        <p className="shelf-cover-title font-serif">{book.title}</p>
        {!compact && book.author ? (
          <p className="mt-2 line-clamp-2 text-xs opacity-80">{book.author}</p>
        ) : null}
      </div>
      {!compact ? (
        <span className="text-[11px] opacity-80">{book.format.toUpperCase()}</span>
      ) : null}
      <BookProgress book={book} className="absolute inset-x-0 bottom-0" />
    </div>
  );
}

export function BookProgress({ book, className }: { book: Book; className?: string }) {
  const percent = Math.max(0, Math.min(100, book.percentComplete ?? 0));
  return (
    <div
      role="meter"
      aria-label={`Reading progress for ${book.title}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("bg-muted h-0.5", className)}
    >
      <div className="bg-brand-accent h-full" style={{ width: `${percent}%` }} />
    </div>
  );
}
