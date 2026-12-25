import { BOOK_LINK_ATTR, openExternalLink } from "@/components/reader/epub-safety";
import { WIDE_ATTR } from "@/components/reader/epub-theme";
import type { ReaderSelectionAnchor } from "@/components/reader/reader-contract";

const SWIPE_MIN = 45;
const SWIPE_MAX_MS = 700;
const TAP_SLOP = 8;
const TAP_MAX_MS = 500;
const SELECTION_DELAY = 140;
const REVEAL_EVERY = 200;

type Point = { x: number; y: number; time: number };

/** 1 = next page, -1 = previous page, 0 = not a page swipe. */
export function swipeTurn(from: Point, to: Point, direction: "ltr" | "rtl"): -1 | 0 | 1 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (
    Math.abs(dx) < SWIPE_MIN ||
    Math.abs(dx) < Math.abs(dy) * 1.5 ||
    to.time - from.time > SWIPE_MAX_MS
  ) {
    return 0;
  }
  return dx < 0 === (direction === "ltr") ? 1 : -1;
}

/** A box inside the chapter frame, in viewport pixels. */
export function toViewport(rect: DOMRect, win: Window): ReaderSelectionAnchor {
  const frame = win.frameElement as HTMLElement | null;
  const box = frame?.getBoundingClientRect();
  if (!frame || !box) {
    return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
  }
  const scaleX = frame.offsetWidth > 0 ? box.width / frame.offsetWidth : 1;
  const scaleY = frame.offsetHeight > 0 ? box.height / frame.offsetHeight : 1;
  return {
    top: box.top + rect.top * scaleY,
    left: box.left + rect.left * scaleX,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  };
}

/** Swipe left or right to turn. Leaves selection, pinch, and sideways-scrolling tables alone. */
export function bindSwipe(
  target: Document | HTMLElement,
  options: {
    enabled: () => boolean;
    direction: () => "ltr" | "rtl";
    turn: (step: -1 | 1) => void;
    signal: AbortSignal;
  },
): void {
  let start: Point | null = null;
  const passive = { passive: true, signal: options.signal };
  const on = (type: string, listener: (event: TouchEvent) => void) =>
    target.addEventListener(type, listener as EventListener, passive);
  const selecting = () => {
    const doc = target.nodeType === 9 ? (target as Document) : (target as HTMLElement).ownerDocument;
    return doc.getSelection()?.isCollapsed === false;
  };

  on("touchstart", (event) => {
    const touch = event.touches[0];
    const inTable = (event.target as Element | null)?.closest?.(`[${WIDE_ATTR}="scroll"]`);
    start =
      touch && event.touches.length === 1 && options.enabled() && !inTable && !selecting()
        ? { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
        : null;
  });
  on("touchcancel", () => {
    start = null;
  });
  on("touchend", (event) => {
    const touch = event.changedTouches[0];
    const from = start;
    start = null;
    if (!touch || !from || event.touches.length > 0 || selecting()) {
      return;
    }
    const step = swipeTurn(
      from,
      { x: touch.clientX, y: touch.clientY, time: event.timeStamp },
      options.direction(),
    );
    if (step !== 0) {
      options.turn(step);
    }
  });
}

export type ChapterInput = {
  signal: AbortSignal;
  onReveal: () => void;
  onKey: (event: KeyboardEvent) => void;
  /** Called with true when text is selected, false when the selection is gone. */
  onSelection: (selected: boolean) => void;
  onLink: (target: string) => void;
  /** A tap that wasn't on a link or control, in chapter coordinates. */
  onTap: (x: number, y: number) => void;
};

/** A chapter is its own document: none of its events reach the app by themselves. */
export function bindChapterInput(doc: Document, win: Window, input: ChapterInput): void {
  const { signal } = input;
  const passive = { passive: true, signal };

  let revealedAt = 0;
  const reveal = (event: Event) => {
    if (event.type === "pointerdown" || event.timeStamp - revealedAt >= REVEAL_EVERY) {
      revealedAt = event.timeStamp;
      input.onReveal();
    }
  };
  win.addEventListener("pointermove", reveal, passive);
  win.addEventListener("wheel", reveal, passive);

  const follow = (event: Event): boolean => {
    const link = (event.target as Element | null)?.closest?.("a");
    if (!link) {
      return false;
    }
    const inside = link.getAttribute(BOOK_LINK_ATTR);
    const outside = link.getAttribute("href");
    event.preventDefault();
    if (inside !== null) {
      input.onLink(inside);
    } else if (outside) {
      openExternalLink(outside);
    }
    return true;
  };
  doc.addEventListener("click", follow, { signal });
  doc.addEventListener(
    "auxclick",
    (event) => {
      if (event.button === 1) {
        follow(event);
      }
    },
    { signal },
  );
  win.addEventListener(
    "keydown",
    (event) => {
      const link = (event.target as Element | null)?.closest?.(`a[${BOOK_LINK_ATTR}]`);
      if (event.key === "Enter" && link && follow(event)) {
        return;
      }
      input.onKey(event);
    },
    { signal },
  );

  let down: Point | null = null;
  win.addEventListener(
    "pointerdown",
    (event) => {
      reveal(event);
      input.onSelection(false);
      down =
        event.isPrimary && event.button === 0
          ? { x: event.clientX, y: event.clientY, time: event.timeStamp }
          : null;
    },
    passive,
  );
  win.addEventListener(
    "pointerup",
    (event) => {
      const from = down;
      down = null;
      const target = event.target as Element | null;
      if (
        from &&
        event.timeStamp - from.time <= TAP_MAX_MS &&
        Math.hypot(event.clientX - from.x, event.clientY - from.y) <= TAP_SLOP &&
        doc.getSelection()?.isCollapsed !== false &&
        !target?.closest?.("a, button, input, select, textarea, summary, audio, video")
      ) {
        input.onTap(event.clientX, event.clientY);
      }
    },
    passive,
  );

  // Touch and keyboard selections never end with a mouseup.
  let timer: ReturnType<typeof setTimeout> | undefined;
  doc.addEventListener(
    "selectionchange",
    () => {
      clearTimeout(timer);
      timer = setTimeout(() => input.onSelection(true), SELECTION_DELAY);
    },
    passive,
  );
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
}
