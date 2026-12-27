"use client";

import { useState } from "react";
import { Share } from "lucide-react";
import { ExportDialog } from "@/components/export/export-dialog";
import { Button } from "@/components/ui/button";

/** “Export” in the reader's Annotations panel (D124). */
export function ExportButton({
  bookId,
  readerTheme,
}: {
  bookId: string;
  readerTheme?: "light" | "dark";
}) {
  const [open, setOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 max-md:min-h-11 pointer-coarse:min-h-11"
        aria-label="Export highlights and notes"
        aria-haspopup="dialog"
        onClick={(event) => {
          setOpener(event.currentTarget);
          setOpen(true);
        }}
      >
        <Share /> Export
      </Button>
      <ExportDialog
        bookId={bookId}
        open={open}
        onOpenChange={setOpen}
        returnFocusTo={opener}
        readerTheme={readerTheme}
      />
    </>
  );
}
