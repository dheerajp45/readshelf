"use client";

import { useRef } from "react";
import {
  BookOpen,
  BookmarkPlus,
  List,
  Moon,
  NotebookPen,
  Save,
  ScanSearch,
  SlidersHorizontal,
  StickyNote,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ReadingIntent } from "@/hooks/use-progress-saver";

/** Phones: one floating button for everything that doesn't fit the top bar. */
export function ReaderToolsMenu({
  open,
  onOpenChange,
  ready,
  readerDark,
  intent,
  bookmarkBusy,
  onContents,
  onAnnotations,
  onDisplay,
  onToggleDark,
  onAddNote,
  onBookmark,
  onSave,
  onIntentChange,
  onLog,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ready: boolean;
  readerDark: boolean;
  intent: ReadingIntent;
  bookmarkBusy: boolean;
  onContents: () => void;
  onAnnotations: () => void;
  onDisplay: () => void;
  onToggleDark: () => void;
  onAddNote: () => void;
  onBookmark: () => void;
  onSave: () => void;
  onIntentChange: (intent: ReadingIntent) => void;
  onLog: () => void;
}) {
  /** Dialogs open after the menu has given focus back. */
  const afterClose = useRef<(() => void) | null>(null);
  return (
    <div className="reader-fab-wrap">
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger asChild>
          <Button type="button" className="reader-fab" aria-label="Open reader tools">
            <SlidersHorizontal />
            <span className="reader-fab-label">Reader tools</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          side="top"
          className="reader-tools-menu"
          data-reader-theme={readerDark ? "dark" : "light"}
          onCloseAutoFocus={(event) => {
            if (afterClose.current) {
              event.preventDefault();
              const action = afterClose.current;
              afterClose.current = null;
              requestAnimationFrame(action);
            }
          }}
        >
          <DropdownMenuLabel>Reader tools</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onContents}>
            <List /> Contents and search
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onAnnotations}>
            <NotebookPen /> Annotations
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              afterClose.current = onDisplay;
            }}
          >
            <SlidersHorizontal /> Display settings
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onToggleDark}>
            {readerDark ? <Sun /> : <Moon />}{" "}
            {readerDark ? "Switch to light mode" : "Switch to dark mode"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onAddNote} disabled={!ready}>
            <StickyNote /> Add note here
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onBookmark} disabled={bookmarkBusy || !ready}>
            <BookmarkPlus /> Bookmark here
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onSave} disabled={!ready}>
            <Save /> Save progress
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onIntentChange(intent === "read" ? "skim" : "read")}>
            <ScanSearch /> {intent === "read" ? "Switch to Skim" : "Return to Read"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              afterClose.current = onLog;
            }}
          >
            <BookOpen /> Log reading
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
