"use client";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useIsMobile } from "@/components/library/library-ui";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Book } from "@/lib/api";
import { useDeleteBook } from "@/lib/queries";

/** Delete = file + everything attached to it (D032). Said plainly before it happens. */
export function DeleteBookDialog({
  book,
  onOpenChange,
}: {
  book: Book | null;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const remove = useDeleteBook();

  async function confirm() {
    if (!book || remove.isPending) {
      return;
    }
    try {
      await remove.mutateAsync(book.id);
      toast.success(`Deleted "${book.title}".`);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete. Try again.");
    }
  }

  function handleOpenChange(next: boolean) {
    if (remove.isPending) {
      return;
    }
    onOpenChange(next);
  }

  const description = (
    <>
      &ldquo;{book?.title}&rdquo; and its file will be removed, along with your progress,
      highlights, notes and bookmarks. This can&apos;t be undone.
    </>
  );

  if (isMobile) {
    return (
      <Sheet open={book !== null} onOpenChange={handleOpenChange}>
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 px-0 pt-0">
          <SheetHeader className="px-4 pt-4 pb-5 text-left">
            <SheetTitle>Delete this book?</SheetTitle>
            <SheetDescription className="text-[14px]">{description}</SheetDescription>
          </SheetHeader>
          <SheetFooter className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={remove.isPending}
              onClick={() => handleOpenChange(false)}
            >
              Keep it
            </Button>
            <Button
              type="button"
              variant="danger"
              size="lg"
              onClick={() => void confirm()}
              disabled={remove.isPending}
            >
              {remove.isPending ? <Loader2 className="animate-spin" /> : null}
              Delete book
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <AlertDialog open={book !== null} onOpenChange={handleOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle>Delete this book?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex flex-row justify-end">
          <AlertDialogCancel disabled={remove.isPending}>Keep it</AlertDialogCancel>
          <Button
            variant="danger"
            onClick={() => void confirm()}
            disabled={remove.isPending}
          >
            {remove.isPending ? <Loader2 className="animate-spin" /> : null}
            Delete book
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
