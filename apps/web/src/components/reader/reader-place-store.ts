"use client";

import { useSyncExternalStore } from "react";
import type { ProgressPosition } from "@/lib/progress";
import { furtherPlace, samePlace } from "@/lib/progress";

export type ReaderPlace = {
  position: ProgressPosition | null;
  furthest: ProgressPosition | null;
  chapterLabel: string | null;
};

/**
 * The live reading place, outside React state: it changes while scrolling, and only the small
 * components that show it may re-render (never the shell or the book).
 */
export class ReaderPlaceStore {
  private place: ReaderPlace = { position: null, furthest: null, chapterLabel: null };
  private readonly listeners = new Set<() => void>();

  get = (): ReaderPlace => this.place;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(change: Partial<ReaderPlace>) {
    const next = { ...this.place, ...change };
    const { position, chapterLabel, furthest } = this.place;
    if (
      next.chapterLabel === chapterLabel &&
      (next.furthest === furthest || samePlace(next.furthest, furthest)) &&
      (next.position === position ||
        (samePlace(next.position, position) && cfiOf(next.position) === cfiOf(position)))
    ) {
      return;
    }
    this.place = next;
    this.listeners.forEach((listener) => listener());
  }

  moveTo(position: ProgressPosition, raiseFurthest: boolean) {
    this.set({
      position,
      ...(raiseFurthest ? { furthest: furtherPlace(this.place.furthest, position) } : {}),
    });
  }
}

function cfiOf(position: ProgressPosition | null): string | undefined {
  return position && "cfi" in position ? position.cfi : undefined;
}

export function useReaderPlace(store: ReaderPlaceStore): ReaderPlace {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
