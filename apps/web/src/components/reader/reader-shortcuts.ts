/** Reader keyboard shortcuts (D127): which key does what, and when a key must be left alone. */

import type { HighlightColor } from "@/lib/api";
import { HIGHLIGHT_ORDER } from "@/lib/highlight-colors";
import { isTypingTarget } from "./reader-keys";

export type ReaderShortcut = "highlight" | "note" | "bookmark" | "search" | "shortcuts";

type ShortcutKeyEvent = Pick<
  KeyboardEvent,
  | "key"
  | "altKey"
  | "ctrlKey"
  | "metaKey"
  | "repeat"
  | "isComposing"
  | "defaultPrevented"
  | "target"
>;

/** Controls that use letter keys themselves, even though they aren't text fields. */
const KEY_OWNERS =
  'select, [role="combobox"], [role="listbox"], [role="textbox"], [role="slider"], [role="spinbutton"]';

/** While one of these is open, keys belong to it, not to the book. */
const OPEN_OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"], [data-reader-overlay]';

function ownsKeys(target: unknown): boolean {
  if (isTypingTarget(target)) {
    return true;
  }
  const element = target as Element | null;
  return typeof element?.closest === "function" && Boolean(element.closest(KEY_OWNERS));
}

/**
 * The shortcut for a key press, or null when the key isn't one or must not fire:
 * while typing (note box, search box, page field), with Ctrl/Meta/Alt held (browser and system
 * shortcuts), on key repeat, mid-composition, or while a dialog, menu or sheet is open.
 */
export function readerShortcutFor(
  event: ShortcutKeyEvent,
  doc: Pick<Document, "querySelector"> | null = typeof document === "undefined" ? null : document,
): ReaderShortcut | null {
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.repeat ||
    event.isComposing ||
    ownsKeys(event.target)
  ) {
    return null;
  }
  const shortcut = shortcutForKey(event.key);
  if (!shortcut || doc?.querySelector(OPEN_OVERLAY)) {
    return null;
  }
  return shortcut;
}

function shortcutForKey(key: string): ReaderShortcut | null {
  switch (key) {
    case "h":
    case "H":
      return "highlight";
    case "n":
    case "N":
      return "note";
    case "b":
    case "B":
      return "bookmark";
    case "/":
      return "search";
    case "?":
      return "shortcuts";
    default:
      return null;
  }
}

export type ShortcutRow = { keys: ReadonlyArray<string>; label: string };

/** What the shortcut list shows. Keep it in step with the handlers. */
export const READER_SHORTCUT_GROUPS: ReadonlyArray<{
  title: string;
  rows: ReadonlyArray<ShortcutRow>;
}> = [
  {
    title: "Mark and find",
    rows: [
      { keys: ["H"], label: "Highlight selected text in your last colour" },
      { keys: ["N"], label: "Add a note to selected text" },
      { keys: ["B"], label: "Bookmark this place" },
      { keys: ["/"], label: "Search in this book" },
      { keys: ["?"], label: "Show these shortcuts" },
    ],
  },
  {
    title: "Move through the book",
    rows: [
      { keys: ["←", "→"], label: "Turn the page in Pages view" },
      { keys: ["PageUp", "PageDown"], label: "Back or forward a page, or a screen in Scroll view" },
      { keys: ["↑", "↓"], label: "Scroll a little in Scroll view" },
      { keys: ["Space"], label: "Scroll down a screen in Scroll view" },
      { keys: ["Home", "End"], label: "Go to the top or bottom in Scroll view" },
    ],
  },
  {
    title: "View",
    rows: [
      { keys: ["F"], label: "Fullscreen on or off" },
      { keys: ["Esc"], label: "Close the open panel or leave fullscreen" },
    ],
  },
];

// ---------- last used highlight colour ----------

const COLOR_KEY = "readshelf:last-highlight-color";
const DEFAULT_COLOR: HighlightColor = "yellow";
let memoryColor: HighlightColor = DEFAULT_COLOR;

function isHighlightColor(value: unknown): value is HighlightColor {
  return HIGHLIGHT_ORDER.includes(value as HighlightColor);
}

/** The colour H uses: the one last picked in the reader, yellow until then. */
export function lastHighlightColor(): HighlightColor {
  try {
    const stored = localStorage.getItem(COLOR_KEY);
    return isHighlightColor(stored) ? stored : memoryColor;
  } catch {
    return memoryColor; // Storage is blocked
  }
}

export function rememberHighlightColor(color: HighlightColor): void {
  memoryColor = color;
  try {
    localStorage.setItem(COLOR_KEY, color);
  } catch {
    // Storage is blocked; this tab still remembers
  }
}
