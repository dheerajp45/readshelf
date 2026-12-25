"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { errorText, isSignedOutError, readerApi } from "@/components/reader/reader-api";
import type { ReaderSelection } from "@/components/reader/reader-contract";
import { keepNoteDraft, readNoteDraft } from "@/components/reader/reader-note-drafts";
import type { NewNoteDraft, NoteEditor } from "@/components/reader/reader-note-drafts";
import type { Highlight, HighlightColor } from "@/lib/api";
import { SubmissionKeys } from "@/lib/idempotency";

/** Request body for a new highlight on the selected text. */
export function highlightBody(selection: ReaderSelection, color: HighlightColor) {
  return {
    textSnapshot: selection.text.slice(0, 2000),
    color,
    position:
      selection.format === "pdf"
        ? { page: selection.page, rects: selection.rects }
        : { cfi: selection.cfiRange, spineIndex: selection.spineIndex },
  };
}

/** The "add note" dialog's state. Text is kept in the tab until it is saved or cancelled. */
export function useNoteEditor(bookId: string, onSaved: () => void) {
  const [draft, setDraft] = useState<NewNoteDraft | null>(() => {
    const kept = readNoteDraft(bookId);
    return kept?.kind === "new" ? kept : null;
  });
  const [restored, setRestored] = useState(draft !== null);
  const [keys, setKeys] = useState(() => new SubmissionKeys(draft?.keys));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; signedOut: boolean } | null>(null);

  const open = useCallback((editor: NoteEditor) => {
    setDraft({
      kind: "new",
      editor,
      body: "",
      highlightId: editor.kind === "highlight" ? editor.highlightId : null,
      keys: [],
    });
    setKeys(new SubmissionKeys());
    setRestored(false);
    setError(null);
  }, []);

  const close = useCallback(() => {
    keepNoteDraft(bookId, null);
    setDraft(null);
    setError(null);
  }, [bookId]);

  function setBody(body: string) {
    if (draft) {
      const next = { ...draft, body, keys: keys.entries() };
      setDraft(next);
      keepNoteDraft(bookId, body.trim() ? next : null);
    }
  }

  async function save() {
    const body = draft?.body.trim();
    if (!draft || !body || saving) {
      return;
    }
    const { editor } = draft;
    if (!editor.position) {
      setError({ message: "Wait for the book to open, then try again.", signedOut: false });
      return;
    }
    setSaving(true);
    setError(null);
    let { highlightId } = draft;
    try {
      if (editor.kind === "passage" && !highlightId) {
        const content = highlightBody(editor.selection, "yellow");
        const { highlight } = await keys.send(content, (idempotencyKey) =>
          readerApi<{ highlight: Highlight }>(`/books/${bookId}/highlights`, {
            method: "POST",
            body: content,
            idempotencyKey,
          }),
        );
        highlightId = highlight.id;
      }
      const content = { body, position: editor.position, highlightId };
      await keys.send(content, (idempotencyKey) =>
        readerApi(`/books/${bookId}/notes`, { method: "POST", body: content, idempotencyKey }),
      );
      toast.success("Note saved");
      close();
      onSaved();
    } catch (error_) {
      // The draft stays, with its keys, so trying again can't save it twice.
      const next = { ...draft, highlightId, keys: keys.entries() };
      setDraft(next);
      keepNoteDraft(bookId, next);
      setError({
        message: errorText(error_, "Couldn't save the note."),
        signedOut: isSignedOutError(error_),
      });
    } finally {
      setSaving(false);
    }
  }

  return { draft, restored, saving, error, open, close, setBody, save };
}

export type NoteEditorState = ReturnType<typeof useNoteEditor>;
