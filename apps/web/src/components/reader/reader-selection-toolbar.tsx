"use client";

import type { CSSProperties } from "react";
import { Highlighter, StickyNote, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_DOT, HIGHLIGHT_LABEL, HIGHLIGHT_ORDER } from "@/lib/highlight-colors";
import { cn } from "@/lib/utils";
import type { ReaderSelectionAnchor } from "./reader-contract";

const TOOLBAR_WIDTH = 330;
const TOOLBAR_HEIGHT = 44;

/** Above the text when it fits, else below. Phones ignore this and pin the bar to the bottom. */
function toolbarStyle(anchor: ReaderSelectionAnchor): CSSProperties {
  const center = anchor.left + anchor.width / 2;
  const above = anchor.top - TOOLBAR_HEIGHT - 10;
  return {
    left: Math.max(
      10,
      Math.min(window.innerWidth - TOOLBAR_WIDTH - 10, center - TOOLBAR_WIDTH / 2),
    ),
    top:
      above >= 8
        ? above
        : Math.min(window.innerHeight - TOOLBAR_HEIGHT - 12, anchor.top + anchor.height + 10),
    width: TOOLBAR_WIDTH,
  };
}

export function SelectionToolbar({
  anchor,
  text,
  busy,
  onHighlight,
  onNote,
  onDismiss,
}: {
  anchor: ReaderSelectionAnchor;
  text: string;
  busy: boolean;
  onHighlight: (color: HighlightColor) => void;
  onNote: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className="reader-selection-toolbar"
      style={toolbarStyle(anchor)}
      role="toolbar"
      onMouseDown={(event) => event.preventDefault()}
      aria-label="Text selection actions"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-selection-action"
        onClick={() => onHighlight("yellow")}
        disabled={busy}
      >
        <Highlighter />
        {busy ? "Saving…" : "Highlight"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-selection-action"
        onClick={onNote}
        disabled={busy}
      >
        <StickyNote />
        Note
      </Button>
      <span className="reader-selection-divider" aria-hidden="true" />
      <div className="reader-selection-colors" role="group" aria-label="Highlight color">
        {HIGHLIGHT_ORDER.map((color) => (
          <button
            key={color}
            type="button"
            className="reader-selection-color"
            aria-label={`Highlight in ${HIGHLIGHT_LABEL[color].toLowerCase()}`}
            title={HIGHLIGHT_LABEL[color]}
            disabled={busy}
            onClick={() => onHighlight(color)}
          >
            <span style={{ backgroundColor: HIGHLIGHT_DOT[color] }} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="reader-selection-dismiss"
        aria-label="Dismiss selection actions"
        onClick={onDismiss}
      >
        <X />
      </button>
      <span className="sr-only">Selected text: {text.slice(0, 160)}</span>
    </div>
  );
}

/** Editor for a saved highlight that was tapped in the book. */
export function HighlightToolbar({
  anchor,
  highlight,
  busy,
  onColor,
  onNote,
  onDelete,
  onDismiss,
}: {
  anchor: ReaderSelectionAnchor;
  highlight: Highlight;
  busy: boolean;
  onColor: (color: HighlightColor) => void;
  onNote: () => void;
  onDelete: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      className="reader-selection-toolbar"
      style={toolbarStyle(anchor)}
      role="toolbar"
      aria-label="Highlight actions"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-selection-action"
        onClick={onNote}
      >
        <StickyNote />
        Note
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-selection-action"
        onClick={onDelete}
      >
        <Trash2 />
        Remove
      </Button>
      <span className="reader-selection-divider" aria-hidden="true" />
      <div className="reader-selection-colors" role="group" aria-label="Highlight color">
        {HIGHLIGHT_ORDER.map((color) => (
          <button
            key={color}
            type="button"
            className={cn("reader-selection-color", highlight.color === color && "is-selected")}
            aria-label={`Use ${HIGHLIGHT_LABEL[color].toLowerCase()}`}
            aria-pressed={highlight.color === color}
            title={HIGHLIGHT_LABEL[color]}
            disabled={busy}
            onClick={() => onColor(color)}
          >
            <span style={{ backgroundColor: HIGHLIGHT_DOT[color] }} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="reader-selection-dismiss"
        aria-label="Close highlight actions"
        onClick={onDismiss}
      >
        <X />
      </button>
      <span className="sr-only">Highlighted text: {highlight.textSnapshot.slice(0, 160)}</span>
    </div>
  );
}
