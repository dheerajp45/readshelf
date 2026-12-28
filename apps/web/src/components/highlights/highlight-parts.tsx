"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Star, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HighlightColor } from "@/lib/api";
import { HIGHLIGHT_LABEL } from "@/lib/highlight-colors";
import type { HighlightItem } from "@/lib/highlight-queries";
import { formatPlaceLabel } from "@/lib/progress";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";

/** Pieces shared by Today's highlights (D123) and the Highlights page (D125). */

export const FOCUS_RING =
  "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

const DOT: Record<HighlightColor, string> = {
  yellow: "bg-r5-dot-yellow",
  green: "bg-r5-dot-green",
  blue: "bg-r5-dot-blue",
  pink: "bg-r5-dot-pink",
};

export function ColorDot({ color }: { color: HighlightColor }) {
  return <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", DOT[color])} />;
}

/** Colour, book and place on one line. Only a long title is cut. */
export function HighlightSource({ highlight }: { highlight: HighlightItem }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-[13px] text-r5-fg-muted">
      <ColorDot color={highlight.color} />
      <span className="sr-only">{HIGHLIGHT_LABEL[highlight.color]} highlight from</span>
      <span className="truncate font-medium text-r5-fg">{highlight.book.title}</span>
      <span aria-hidden="true">·</span>
      <span className="shrink-0">{formatPlaceLabel(highlight.position)}</span>
    </p>
  );
}

/**
 * The passage and its notes. Long text is cut to a few lines, with "Show all" only when something
 * is really hidden.
 */
export function HighlightText({
  highlight,
  className,
  footer,
}: {
  highlight: HighlightItem;
  className?: string;
  /** Lays out the "Show all" button with the caller's own controls. */
  footer: (showAll: ReactNode) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || expanded) {
      return;
    }
    const check = () =>
      setClipped(
        [...box.querySelectorAll("[data-clamp]")].some(
          (element) => element.scrollHeight > element.clientHeight + 1,
        ),
      );
    check();
    const observer = new ResizeObserver(check);
    observer.observe(box);
    return () => observer.disconnect();
  }, [expanded]);

  const hasNotes = highlight.notes.length > 0;
  return (
    <>
      <div ref={ref} className={cn("grid content-start gap-3", className)}>
        <blockquote
          data-clamp=""
          className={cn(
            "font-serif text-[17px] leading-[1.6] break-words whitespace-pre-line text-r5-fg",
            !expanded && (hasNotes ? "line-clamp-4" : "line-clamp-6"),
          )}
        >
          {highlight.textSnapshot}
        </blockquote>
        {hasNotes ? (
          <ul aria-label="Your notes" className="grid gap-2">
            {(expanded ? highlight.notes : highlight.notes.slice(0, 1)).map((note) => (
              <li
                key={note.id}
                className="flex gap-2 rounded-r5-md bg-r5-muted px-3 py-2 text-[14px] leading-normal text-r5-fg"
              >
                <StickyNote
                  className="mt-[3px] size-3.5 shrink-0 text-r5-fg-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span
                  data-clamp=""
                  className={cn(
                    "min-w-0 break-words whitespace-pre-line",
                    !expanded && "line-clamp-2",
                  )}
                >
                  {note.body}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {footer(
        clipped || expanded || highlight.notes.length > 1 ? (
          <Button
            type="button"
            variant="ghost"
            aria-expanded={expanded}
            className="h-11 px-3 aria-expanded:bg-transparent sm:h-9"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show less" : "Show all"}
          </Button>
        ) : null,
      )}
    </>
  );
}

export function FavouriteButton({
  favourite,
  className,
  ...props
}: { favourite: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      aria-pressed={favourite}
      className={cn(className, favourite && cn(SELECTED_CONTROL, "hover:bg-r5-accent-soft hover:text-r5-accent-ink"))}
      {...props}
    >
      <Star strokeWidth={1.75} className={cn(favourite && "fill-current")} />
      Favourite
    </Button>
  );
}
