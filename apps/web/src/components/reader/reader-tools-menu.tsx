"use client";

import { useRef } from "react";
import type { ReactNode } from "react";
import {
  BookOpen,
  BookmarkPlus,
  List,
  Moon,
  NotebookPen,
  ScanSearch,
  SlidersHorizontal,
  StickyNote,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ReadingIntent } from "@/hooks/use-progress-saver";

/**
 * Phones: one floating button opens one sheet with every reader tool, in three groups.
 * Save lives in the top bar, so it isn't repeated here.
 */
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
  onIntentChange: (intent: ReadingIntent) => void;
  onLog: () => void;
}) {
  /** The next sheet or dialog opens once this one has handed focus back. */
  const afterClose = useRef<(() => void) | null>(null);
  const run = (action: () => void, { later = false } = {}) => {
    if (later) {
      afterClose.current = action;
      onOpenChange(false);
    } else {
      onOpenChange(false);
      action();
    }
  };

  return (
    <div className="reader-fab-wrap">
      <Button
        type="button"
        className="reader-fab"
        aria-label="Open reader tools"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => onOpenChange(true)}
      >
        <SlidersHorizontal />
        <span className="reader-fab-label">Reader tools</span>
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="reader-sheet reader-tools-sheet gap-0"
          data-reader-theme={readerDark ? "dark" : "light"}
          onCloseAutoFocus={(event) => {
            const action = afterClose.current;
            if (action) {
              event.preventDefault();
              afterClose.current = null;
              requestAnimationFrame(action);
            }
          }}
        >
          <SheetHeader className="reader-panel-head">
            <SheetTitle className="font-sans text-[15px] font-semibold text-r5-fg">
              Reader tools
            </SheetTitle>
            <SheetDescription className="sr-only">
              Find your way, change the view, or mark this place.
            </SheetDescription>
          </SheetHeader>
          <div className="reader-tools-groups">
            <ToolGroup label="Find your way">
              <Tool icon={<List />} label="Contents and search" onClick={() => run(onContents)} />
              <Tool icon={<NotebookPen />} label="Annotations" onClick={() => run(onAnnotations)} />
            </ToolGroup>
            <ToolGroup label="View">
              <Tool
                icon={<SlidersHorizontal />}
                label="Display and zoom"
                onClick={() => run(onDisplay, { later: true })}
              />
              <Tool
                icon={readerDark ? <Sun /> : <Moon />}
                label={readerDark ? "Light mode" : "Dark mode"}
                onClick={() => run(onToggleDark)}
              />
              <Tool
                icon={<ScanSearch />}
                label={intent === "read" ? "Switch to Skim" : "Return to Read"}
                detail={
                  intent === "read"
                    ? "Browse without moving your progress"
                    : "Your progress follows you again"
                }
                onClick={() => run(() => onIntentChange(intent === "read" ? "skim" : "read"))}
              />
            </ToolGroup>
            <ToolGroup label="This place">
              <Tool
                icon={<BookmarkPlus />}
                label="Bookmark here"
                disabled={bookmarkBusy || !ready}
                onClick={() => run(onBookmark)}
              />
              <Tool
                icon={<StickyNote />}
                label="Add note here"
                disabled={!ready}
                onClick={() => run(onAddNote)}
              />
              <Tool
                icon={<BookOpen />}
                label="Log reading"
                detail="Pages you read away from the app"
                onClick={() => run(onLog, { later: true })}
              />
            </ToolGroup>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ToolGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="reader-tools-group" aria-label={label}>
      <h3 className="reader-tools-group-label">{label}</h3>
      <div className="reader-tools-list">{children}</div>
    </section>
  );
}

function Tool({
  icon,
  label,
  detail,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  detail?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="reader-tool-row" disabled={disabled} onClick={onClick}>
      <span className="reader-tool-row-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="reader-tool-row-text">
        <span>{label}</span>
        {detail ? <span className="reader-tool-row-detail">{detail}</span> : null}
      </span>
    </button>
  );
}
