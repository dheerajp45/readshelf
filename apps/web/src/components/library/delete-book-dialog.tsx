"use client";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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

  return (
    <AlertDialog open={book !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent className="library-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-xl font-medium">
            Delete this book?
          </AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{book?.title}&rdquo; and its file will be removed from your library, along with
            any progress, highlights and notes for it. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Keep it</AlertDialogCancel>
          <Button variant="destructive" onClick={confirm} disabled={remove.isPending}>
            {remove.isPending ? <Loader2 className="animate-spin" /> : null}
            Delete book
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
