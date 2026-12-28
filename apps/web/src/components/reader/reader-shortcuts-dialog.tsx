"use client";

import { Fragment } from "react";
import type { MouseEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { READER_SHORTCUT_GROUPS } from "./reader-shortcuts";

function Key({ children }: { children: string }) {
  return (
    <kbd className="border-r5-border-strong bg-r5-surface text-r5-fg rounded-r5-sm inline-flex h-6 min-w-6 items-center justify-center border px-1.5 font-mono text-[12px] leading-none font-medium">
      {children}
    </kbd>
  );
}

/** The list of reader keys (D127). Opened with `?` or from the Display panel. */
export function ReaderShortcutsDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  readerTheme,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  readerTheme: "light" | "dark";
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="reader-shortcuts-dialog max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto"
        data-reader-theme={readerTheme}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Shortcuts pause while you type in a note or the search box, and when Ctrl, Alt or ⌘ is
            held.
          </DialogDescription>
        </DialogHeader>
        {READER_SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} className="grid gap-2" aria-label={group.title}>
            <h3 className="text-r5-fg-muted text-[13px] font-medium">{group.title}</h3>
            <dl className="grid gap-1.5">
              {group.rows.map((row) => (
                <div
                  key={row.label}
                  className="border-r5-border flex items-center justify-between gap-4 border-b pb-1.5 last:border-b-0 last:pb-0"
                >
                  <dt className="text-r5-fg text-[13.5px]">{row.label}</dt>
                  <dd className="flex shrink-0 items-center gap-1">
                    {row.keys.map((key, index) => (
                      <Fragment key={key}>
                        {index > 0 ? (
                          <span className="text-r5-fg-subtle text-[12px]">or</span>
                        ) : null}
                        <Key>{key}</Key>
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}

/** The trigger that opened the panel this button sits in, so focus can go back there. */
function panelTrigger(button: HTMLElement): HTMLElement | null {
  const panel = button.closest('[role="dialog"]');
  if (!panel?.id) {
    return null;
  }
  const trigger = document.querySelector(`[aria-controls="${CSS.escape(panel.id)}"]`);
  return trigger instanceof HTMLElement ? trigger : null;
}

/** Keyboard tips at the foot of the Display panel. Hidden on touch screens (reader.css). */
export function ReaderKeyTips({
  onShowAll,
}: {
  onShowAll: (returnFocusTo: HTMLElement | null) => void;
}) {
  return (
    // The class sits alone on the wrapper so a layout utility can't override its hiding.
    <div className="reader-key-tips">
      <div className="grid gap-1.5">
        <p className="font-mono text-[11.5px]">← → or PageUp PageDown: turn pages</p>
        <p className="font-mono text-[11.5px]">F: fullscreen · Esc: exit</p>
        <p className="flex items-center gap-1.5">
          <button
            type="button"
            className="text-r5-fg hover:text-r5-accent rounded-r5-sm text-[12px] font-medium underline underline-offset-2"
            onClick={(event: MouseEvent<HTMLButtonElement>) =>
              onShowAll(panelTrigger(event.currentTarget))
            }
          >
            All keyboard shortcuts
          </button>
          <Key>?</Key>
        </p>
      </div>
    </div>
  );
}
