"use client";

import { ExportChoices } from "@/components/export/export-choices";
import { useIsMobile } from "@/components/library/library-ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const TITLE = "Export highlights and notes";

type Props = {
  bookId: string;
  /** Shown when the dialog opens away from the book itself. */
  bookTitle?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that asked for it, which gets focus back. */
  returnFocusTo?: HTMLElement | null;
  readerTheme?: "light" | "dark";
};

/** A sheet on phones, a small dialog elsewhere. */
export function ExportDialog({
  bookId,
  bookTitle,
  open,
  onOpenChange,
  returnFocusTo,
  readerTheme,
}: Props) {
  const isMobile = useIsMobile();
  const description = `Highlights, notes and bookmarks from ${bookTitle ? `“${bookTitle}”` : "this book"}.`;
  const restoreFocus = (event: Event) => {
    if (returnFocusTo?.isConnected) {
      event.preventDefault();
      returnFocusTo.focus({ preventScroll: true });
    }
  };

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="gap-0"
          data-reader-theme={readerTheme}
          onCloseAutoFocus={restoreFocus}
        >
          <SheetHeader className="pr-12">
            <SheetTitle className="text-[16px]">{TITLE}</SheetTitle>
            <SheetDescription className="break-words">{description}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pt-2">
            <ExportChoices bookId={bookId} />
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-reader-theme={readerTheme} onCloseAutoFocus={restoreFocus}>
        <DialogHeader>
          <DialogTitle>{TITLE}</DialogTitle>
          <DialogDescription className="break-words">{description}</DialogDescription>
        </DialogHeader>
        <ExportChoices bookId={bookId} />
      </DialogContent>
    </Dialog>
  );
}
