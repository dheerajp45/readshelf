"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import type { useAnnotations } from "@/hooks/use-annotations";
import { positionFromUnknown } from "@/lib/progress";
import type { ProgressPosition } from "@/lib/progress";

/**
 * `/read/:id?highlight=:id` (Open in book, D123 and D125) jumps to that passage once the book is
 * open, the same way as choosing it in Annotations (with "Back to page N", D126). The address is then cleaned, so a reload
 * returns to the reading place.
 */
export function useHighlightTarget(
  ready: boolean,
  { highlights, isFetching }: Pick<ReturnType<typeof useAnnotations>, "highlights" | "isFetching">,
  jump: (position: ProgressPosition) => void,
) {
  const done = useRef(false);

  useEffect(() => {
    if (!ready || done.current) {
      return;
    }
    const url = new URL(window.location.href);
    const id = url.searchParams.get("highlight");
    const target = highlights.find((highlight) => highlight.id === id);
    if (id && !target && isFetching) {
      return;
    }
    done.current = true;
    if (!id) {
      return;
    }
    url.searchParams.delete("highlight");
    window.history.replaceState(null, "", url);
    const position = positionFromUnknown(target?.position);
    if (position) {
      jump(position);
    } else {
      toast.info("Couldn't find that highlight. The book is open where you stopped.");
    }
  }, [ready, highlights, isFetching, jump]);
}
