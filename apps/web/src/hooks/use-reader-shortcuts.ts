"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { readerShortcutFor } from "@/components/reader/reader-shortcuts";

export type ReaderShortcutActions = {
  /** Book keys wait until the book is on screen. */
  ready: boolean;
  /** Null when no text is selected. */
  highlight: (() => void) | null;
  /** Null when there's no selected text or open highlight to note on. */
  note: (() => void) | null;
  bookmark: () => void;
  /** Opens Contents and search; its search box focuses itself when it appears. */
  openSearch: () => void;
};

const HINT_ID = "reader-shortcut-hint";

/** Focus the search box if Contents is already open. */
function focusSearchBox(): boolean {
  const input = document.getElementById("reader-search");
  if (!(input instanceof HTMLInputElement)) {
    return false;
  }
  input.focus();
  input.select();
  return true;
}

/**
 * Desktop reader shortcuts (D127). Listens on this window; EPUB chapters run in an iframe, so
 * pass `onKey` to the EPUB reader's key forwarding too. Each key calls the same action as its
 * button, so saving, toasts and repeat protection are the button's own.
 */
export function useReaderShortcuts(actions: ReaderShortcutActions) {
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  const [listOpen, setListOpen] = useState(false);
  /** Where focus goes when the list closes. */
  const returnFocus = useRef<HTMLElement | null>(null);

  const openList = useCallback((from: HTMLElement | null) => {
    returnFocus.current = from;
    setListOpen(true);
  }, []);

  const onKey = useCallback(
    (event: KeyboardEvent) => {
      const shortcut = readerShortcutFor(event);
      if (!shortcut) {
        return;
      }
      const current = actionsRef.current;
      if (shortcut === "shortcuts") {
        event.preventDefault();
        const active = document.activeElement;
        openList(active instanceof HTMLElement && active !== document.body ? active : null);
        return;
      }
      if (!current.ready) {
        return;
      }
      event.preventDefault();
      switch (shortcut) {
        case "highlight":
          if (current.highlight) {
            current.highlight();
          } else {
            toast.info("Select some text first, then press H to highlight it.", { id: HINT_ID });
          }
          return;
        case "note":
          if (current.note) {
            current.note();
          } else {
            toast.info("Select some text first, then press N to add a note to it.", {
              id: HINT_ID,
            });
          }
          return;
        case "bookmark":
          current.bookmark();
          return;
        case "search":
          if (!focusSearchBox()) {
            current.openSearch();
          }
      }
    },
    [openList],
  );

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  /** Dialog close: back to where the reader was, or to the book if that place is gone. */
  const onListCloseAutoFocus = useCallback((event: Event) => {
    event.preventDefault();
    const target = returnFocus.current;
    returnFocus.current = null;
    const fallback = document.getElementById("reading-stage");
    (target?.isConnected ? target : fallback)?.focus({ preventScroll: true });
  }, []);

  return { onKey, listOpen, setListOpen, openList, onListCloseAutoFocus };
}
