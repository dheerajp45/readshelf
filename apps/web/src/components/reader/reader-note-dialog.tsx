"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { NoteEditorState } from "@/hooks/use-note-editor";
import { formatPlaceLabel } from "@/lib/progress";
import { signInHref } from "./reader-api";

export function ReaderNoteDialog({
  bookId,
  notes,
  spineLabels,
  readerTheme,
}: {
  bookId: string;
  notes: NoteEditorState;
  spineLabels: Readonly<Record<number, string>>;
  readerTheme: "light" | "dark";
}) {
  const { draft, restored, saving, error } = notes;
  const editor = draft?.editor;
  const onPassage = editor !== undefined && editor.kind !== "location";
  const where =
    editor?.kind === "passage"
      ? "Saved against this place in the book."
      : `Saved at ${editor?.position ? formatPlaceLabel(editor.position, spineLabels) : "your current place"}.`;

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(open) => !open && !saving && notes.close()}>
      <DialogContent
        className="reader-note-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        data-reader-theme={readerTheme}
      >
        <DialogHeader>
          <DialogTitle>{onPassage ? "Add note to passage" : "Add note here"}</DialogTitle>
          <DialogDescription>
            {restored ? "This note wasn't saved yet. " : ""}
            {where}
          </DialogDescription>
        </DialogHeader>
        {onPassage ? <blockquote className="reader-note-quote">{editor.text}</blockquote> : null}
        <label className="sr-only" htmlFor="reader-note-body">
          Note
        </label>
        <textarea
          id="reader-note-body"
          className="reader-note-textarea"
          value={draft?.body ?? ""}
          onChange={(event) => notes.setBody(event.target.value)}
          maxLength={5000}
          rows={5}
          placeholder="What do you want to remember?"
          autoFocus
        />
        {error ? (
          <p className="reader-note-error" role="alert">
            <span>{error.message} Your draft is kept.</span>
            {error.signedOut ? (
              <Link className="reader-inline-retry" href={signInHref(bookId)}>
                Sign in
              </Link>
            ) : (
              <button
                type="button"
                className="reader-inline-retry"
                disabled={saving}
                onClick={() => void notes.save()}
              >
                Try again
              </button>
            )}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={notes.close} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void notes.save()} disabled={saving || !draft?.body.trim()}>
            {saving ? "Saving…" : "Save note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
