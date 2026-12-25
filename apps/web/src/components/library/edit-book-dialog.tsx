"use client";

import { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/form";
import { BookCover } from "@/components/library/book-cover";
import { useIsMobile } from "@/components/library/library-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Book } from "@/lib/api";
import {
  COVER_TYPES,
  MAX_COVER_BYTES,
  useBooks,
  useRenameBook,
  useSetBookCover,
} from "@/lib/queries";

/** Title, author and cover are editable; page totals are not (D033, D034, D112). */
export function EditBookDialog({
  book,
  onOpenChange,
}: {
  book: Book | null;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Sheet open={book !== null} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="gap-0 px-0 pt-0">
          {book ? (
            <EditForm key={book.id} book={book} mobile onDone={() => onOpenChange(false)} />
          ) : null}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={book !== null} onOpenChange={onOpenChange}>
      <DialogContent size="md" className="max-h-[calc(100dvh-32px)] overflow-y-auto">
        {book ? <EditForm key={book.id} book={book} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  book,
  mobile = false,
  onDone,
}: {
  book: Book;
  mobile?: boolean;
  onDone: () => void;
}) {
  const rename = useRenameBook();
  const [error, setError] = useState<string | null>(null);
  // `book` is a snapshot taken when the dialog opened, so read the cover from the live list
  const { data: books } = useBooks();
  const live = books?.find((entry) => entry.id === book.id);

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

  const body = (
    <div className="grid gap-5">
      <CoverControl
        book={{
          ...book,
          hasCover: Boolean((live ?? book).hasCover),
          coverUrl: live?.coverUrl,
        }}
        mobile={mobile}
      />

      <Field
        id="title"
        name="title"
        label="Title"
        defaultValue={book.title}
        maxLength={300}
        required
        autoFocus={!mobile}
        className={mobile ? "[&_input]:h-11" : undefined}
      />
      <Field
        id="author"
        name="author"
        label="Author"
        defaultValue={book.author ?? ""}
        maxLength={300}
        className={mobile ? "[&_input]:h-11" : undefined}
      />
      <FormError message={error} />
    </div>
  );

  if (mobile) {
    return (
      <form onSubmit={onSubmit} className="flex flex-col">
        <SheetHeader className="px-4 pt-4 pb-3 pr-12 text-left">
          <SheetTitle>Edit details</SheetTitle>
          <SheetDescription>Change how this book appears in your library.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-5">{body}</div>
        <SheetFooter className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" size="lg" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" size="lg" disabled={rename.isPending}>
            {rename.isPending ? <Loader2 className="animate-spin" /> : null}
            Save
          </Button>
        </SheetFooter>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Edit details</DialogTitle>
        <DialogDescription>Change how this book appears in your library.</DialogDescription>
      </DialogHeader>
      {body}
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

const ACCEPTED_COVER_TYPES: ReadonlyArray<string> = COVER_TYPES;

/** D112: upload, change or remove the cover. Changes apply right away, separate from Save. */
function CoverControl({
  book,
  mobile,
}: {
  book: Book & { hasCover: boolean };
  mobile: boolean;
}) {
  const setCover = useSetBookCover();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [confirming, setConfirming] = useState(false);

  async function apply(file: File | null) {
    if (busy) {
      return;
    }
    setError(null);
    setBusy(file ? "upload" : "remove");
    try {
      await setCover.mutateAsync({ id: book.id, file });
      toast.success(file ? "Cover updated." : "Cover removed.");
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn't update the cover. Try again.");
    } finally {
      setBusy(null);
      setConfirming(false);
    }
  }

  function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (!ACCEPTED_COVER_TYPES.includes(file.type)) {
      setError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setError("This image is over 2 MB. Choose a smaller one.");
      return;
    }
    void apply(file);
  }

  const size = mobile ? "default" : "sm";

  return (
    <div className="flex items-start gap-4">
      <div className="w-20 shrink-0">
        <BookCover book={book} size="preview" />
      </div>
      <div role="group" aria-labelledby={`cover-label-${book.id}`} className="min-w-0 flex-1">
        <p id={`cover-label-${book.id}`} className="text-[13px] font-medium text-r5-fg">
          Cover
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size={size}
            disabled={busy !== null}
            aria-describedby={`cover-help-${book.id}`}
            onClick={() => inputRef.current?.click()}
          >
            {busy === "upload" ? <Loader2 className="animate-spin" /> : <Upload />}
            {busy === "upload" ? "Uploading…" : book.hasCover ? "Change cover" : "Upload cover"}
          </Button>
          {book.hasCover ? (
            <Button
              type="button"
              variant="ghost"
              size={size}
              disabled={busy !== null}
              aria-expanded={confirming}
              onClick={() => setConfirming(true)}
            >
              Remove cover
            </Button>
          ) : null}
        </div>
        {confirming && book.hasCover ? (
          <div role="group" aria-label="Remove cover?" className="mt-3">
            <p className="text-[13px] leading-[1.45] text-r5-fg">
              Remove this cover? You can&apos;t bring it back, but you can upload another.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="danger"
                size={size}
                disabled={busy !== null}
                onClick={() => void apply(null)}
              >
                {busy === "remove" ? <Loader2 className="animate-spin" /> : null}
                Remove
              </Button>
              <Button
                type="button"
                variant="outline"
                size={size}
                autoFocus
                disabled={busy !== null}
                onClick={() => setConfirming(false)}
              >
                Keep it
              </Button>
            </div>
          </div>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept={COVER_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFile}
        />
        <p id={`cover-help-${book.id}`} className="mt-2 text-[13px] leading-[1.45] text-r5-fg-muted">
          JPG, PNG or WebP, up to 2 MB. Without one, we show the title and author.
        </p>
        {error ? (
          <p role="alert" className="mt-2 text-[13px] leading-[1.45] text-r5-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
