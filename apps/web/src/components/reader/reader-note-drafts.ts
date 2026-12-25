import type { ProgressPosition } from "@/lib/progress";
import type { ReaderSelection } from "./reader-contract";

export type NoteEditor =
  | { kind: "location"; position: ProgressPosition | null }
  | { kind: "highlight"; text: string; position: ProgressPosition; highlightId: string }
  | { kind: "passage"; text: string; position: ProgressPosition; selection: ReaderSelection };

/** Idempotency keys travel with the draft, so a retry after signing in can't save twice. */
export type NewNoteDraft = {
  kind: "new";
  editor: NoteEditor;
  body: string;
  /** Set once the passage's highlight is saved. */
  highlightId: string | null;
  keys: Array<[string, string]>;
};
export type EditedNoteDraft = { kind: "edit"; noteId: string; body: string };
export type NoteDraft = NewNoteDraft | EditedNoteDraft;

const draftKey = (bookId: string) => `readshelf.noteDraft.${bookId}`;

/** Note text that failed to save. Session storage: it survives a sign-in, not the tab. */
export function keepNoteDraft(bookId: string, draft: NoteDraft | null) {
  try {
    if (draft) {
      sessionStorage.setItem(draftKey(bookId), JSON.stringify(draft));
    } else {
      sessionStorage.removeItem(draftKey(bookId));
    }
  } catch {
    // Storage blocked: the text still stays in the open editor.
  }
}

export function readNoteDraft(bookId: string): NoteDraft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(draftKey(bookId)) ?? "null") as NoteDraft | null;
    if (typeof raw?.body !== "string") {
      return null;
    }
    if (raw.kind === "edit") {
      return typeof raw.noteId === "string" ? raw : null;
    }
    return raw.kind === "new" && raw.editor && typeof raw.editor === "object"
      ? { ...raw, keys: Array.isArray(raw.keys) ? raw.keys : [] }
      : null;
  } catch {
    return null;
  }
}
