import { isPdfPosition, isPositionBehind, samePlace } from "@/lib/progress";
import type { ProgressPosition } from "@/lib/progress";
import { pdfSpreadPages } from "./page-layout";
import type { PageLayout } from "./page-layout";
import type { ReaderOutlineItem } from "./reader-contract";
import { currentOutlineId } from "./reader-place";
import type { ReaderPlaceStore } from "./reader-place-store";
import type { PlaceSaveQueue } from "./reader-save-queue";

/** A jump further than this many pages, or into another chapter, offers the way back (D126). */
const BIG_JUMP_PAGES = 2;
/** Reading on this many pages past the landing means the reader has settled there. */
const SETTLED_TURNS = 3;
/** EPUB text has no fixed pages; this many characters count as one. */
export const EPUB_PAGE_CHARS = 1500;
/** Paged EPUBs move a whole screen at a time. Anything smaller is the same screen measured again. */
const EPUB_TURN_MIN_CHARS = 100;

/** Where the reader was before the jump. */
export type ReturnPlace = { position: ProgressPosition; chapterLabel: string | null };

/** What the rules need to know about the open book. */
export type ReturnView = {
  /** Skim has its own way back, so jumps there never offer this one. */
  reading: boolean;
  outline: ReadonlyArray<ReaderOutlineItem>;
  pageLayout: PageLayout;
  /** Pages mode, where every move is a page turn. */
  paged: boolean;
};

/** Spreads turn two pages at once, so they count as one step from their first page. */
function pageStep(page: number, layout: PageLayout): number {
  return pdfSpreadPages(page, Infinity, layout)[0] ?? page;
}

export function isBigJump(from: ProgressPosition, to: ProgressPosition, view: ReturnView): boolean {
  if (isPdfPosition(from) && isPdfPosition(to)) {
    const chapters = view.outline.filter((item) => item.depth === 0);
    return (
      Math.abs(pageStep(from.page, view.pageLayout) - pageStep(to.page, view.pageLayout)) >
        BIG_JUMP_PAGES || currentOutlineId(chapters, from.page) !== currentOutlineId(chapters, to.page)
    );
  }
  if (!isPdfPosition(from) && !isPdfPosition(to)) {
    return (
      from.spineIndex !== to.spineIndex ||
      Math.abs(from.charOffset - to.charOffset) > BIG_JUMP_PAGES * EPUB_PAGE_CHARS
    );
  }
  return false;
}

/** True when `to` is at least one page past `from`. */
function isPageAhead(from: ProgressPosition, to: ProgressPosition, view: ReturnView): boolean {
  if (isPdfPosition(from) && isPdfPosition(to)) {
    return pageStep(to.page, view.pageLayout) > pageStep(from.page, view.pageLayout);
  }
  if (isPdfPosition(from) || isPdfPosition(to) || !isPositionBehind(from, to)) {
    return false;
  }
  return (
    to.spineIndex > from.spineIndex ||
    to.charOffset - from.charOffset >= (view.paged ? EPUB_TURN_MIN_CHARS : EPUB_PAGE_CHARS)
  );
}

type Deps = {
  queue: Pick<PlaceSaveQueue, "pause" | "resume">;
  place: Pick<ReaderPlaceStore, "get">;
};

/**
 * "Back to where I was" (D126). One big jump remembers the old place and pauses auto-save, until
 * the reader goes back, settles where they landed, closes the button or saves.
 */
export class ReturnPoint {
  /** The old place. Auto-save is paused exactly while this is set. */
  private from: ReturnPlace | null = null;
  /** A jump has started and its landing isn't known yet. */
  private leaving: ReturnPlace | null = null;
  /** On the way back: still paused until the old place is on screen. */
  private returning = false;
  /** Furthest place read since landing, so flipping back and forth isn't "reading on". */
  private tip: ProgressPosition | null = null;
  private turns = 0;
  private view: ReturnView = { reading: true, outline: [], pageLayout: "single", paged: true };
  private readonly listeners = new Set<() => void>();

  constructor(private readonly deps: Deps) {}

  setView(view: ReturnView) {
    this.view = view;
  }

  /** The place the button offers, or null when there is no button. */
  getShown = (): ReturnPlace | null => (this.returning ? null : this.from);

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** A jump begins. Page turns never call this. */
  startJump = () => {
    const { position, chapterLabel } = this.deps.place.get();
    if (this.from) {
      this.leaving = this.from; // a second jump still leads back to where reading stopped
    } else if (position && this.view.reading) {
      this.leaving = { position, chapterLabel };
    }
  };

  /** The jump is over and its landing has been reported. */
  endJump = () => {
    this.leaving = null;
    if (this.returning) {
      this.clear();
    }
  };

  /** A jump to a known place. EPUB landings are only sure once the engine reports them. */
  leaveFor = (target: ProgressPosition) => {
    this.startJump();
    if (isPdfPosition(target)) {
      this.arrive(target);
      this.endJump();
    }
  };

  /** Every place the engine reports. False while it must not count as reading. */
  arrive(position: ProgressPosition): boolean {
    const origin = this.leaving ?? this.from;
    if (!origin) {
      return true;
    }
    const away = isBigJump(origin.position, position, this.view);
    if (this.leaving) {
      if (away) {
        this.show(this.leaving, position);
        return false;
      }
      this.clear();
      return true;
    }
    if (this.returning ? !away : samePlace(position, origin.position)) {
      this.clear();
      return true;
    }
    if (!this.returning && this.tip && isPageAhead(this.tip, position, this.view)) {
      this.tip = position;
      this.turns += 1;
      if (this.turns >= SETTLED_TURNS) {
        this.clear();
        return true;
      }
    }
    return false;
  }

  /** The button was pressed: where to go. Saving resumes once that place is on screen. */
  goBack(): ProgressPosition | null {
    if (!this.from) {
      return null;
    }
    this.leaving = null;
    this.returning = true;
    this.notify();
    return this.from.position;
  }

  /** Forget the old place and let auto-save go on. Returns the place that was offered. */
  clear(): ProgressPosition | null {
    const from = this.from;
    if (from) {
      this.from = null;
      this.returning = false;
      this.tip = null;
      this.deps.queue.resume();
      this.notify();
    }
    return from?.position ?? null;
  }

  private show(from: ReturnPlace, landing: ProgressPosition) {
    this.from = from;
    this.returning = false;
    this.tip = landing;
    this.turns = 0;
    this.deps.queue.pause();
    this.notify();
  }

  private notify() {
    this.listeners.forEach((listener) => listener());
  }
}
