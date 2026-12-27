"use client";

import { useLayoutEffect, useState } from "react";
import type { ReaderPlaceStore } from "@/components/reader/reader-place-store";
import { ReturnPoint } from "@/components/reader/reader-return-point";
import type { ReturnView } from "@/components/reader/reader-return-point";
import type { PlaceSaveQueue } from "@/components/reader/reader-save-queue";

/** One return point per open book (D126). It keeps its identity, so engine callbacks can too. */
export function useReturnPoint(
  queue: PlaceSaveQueue,
  place: ReaderPlaceStore,
  { reading, outline, pageLayout, paged }: ReturnView,
): ReturnPoint {
  const [point] = useState(() => new ReturnPoint({ queue, place }));
  useLayoutEffect(() => {
    point.setView({ reading, outline, pageLayout, paged });
  }, [point, reading, outline, pageLayout, paged]);
  return point;
}
