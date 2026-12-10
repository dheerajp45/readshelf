"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Book } from "@/lib/api";
import { useRenameBook } from "@/lib/queries";

/** Title and author are editable; page totals are not (D033, D034). */
export function EditBookDialog({
  book,
  onOpenChange,
}: {
  book: Book | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={book !== null} onOpenChange={onOpenChange}>
      <DialogContent className="library-dialog sm:max-w-md">
        {book ? <EditForm key={book.id} book={book} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ book, onDone }: { book: Book; onDone: () => void }) {
  const rename = useRenameBook();
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rename.isPending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    const author = String(form.get("author")).trim();
    if (!title) {
      setError("The title can't be empty.");
      return;
    }
    setError(null);
    try {
      await rename.mutateAsync({ id: book.id, title, author: author || null });
      toast.success("Saved.");
      onDone();
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn't save. Try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="font-serif text-xl font-medium">Edit details</DialogTitle>
        <DialogDescription>Change how this book appears in your library.</DialogDescription>
      </DialogHeader>
      <Field
        id="title"
        name="title"
        label="Title"
        defaultValue={book.title}
        maxLength={300}
        required
        autoFocus
      />
      <Field
        id="author"
        name="author"
        label="Author"
        defaultValue={book.author ?? ""}
        maxLength={300}
      />
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={rename.isPending}>
          {rename.isPending ? <Loader2 className="animate-spin" /> : null}
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
