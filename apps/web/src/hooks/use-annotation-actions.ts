"use client";

import { useState } from "react";
import { toast } from "sonner";
import { errorText, readerApi } from "@/components/reader/reader-api";
import type { ReaderSelection } from "@/components/reader/reader-contract";
import { highlightBody } from "@/hooks/use-note-editor";
import type { HighlightColor } from "@/lib/api";
import { SubmissionKeys } from "@/lib/idempotency";
import type { ProgressPosition } from "@/lib/progress";

/** Saving bookmarks and highlights from the book. One request at a time; retries reuse their key. */
export function useAnnotationActions(bookId: string, refresh: () => Promise<unknown>) {
  const [busy, setBusy] = useState<"highlight" | "bookmark" | null>(null);
  const [keys] = useState(() => new SubmissionKeys());

  /** True when it was saved. */
  async function run(
    kind: "highlight" | "bookmark",
    request: { method: "POST" | "PATCH"; path: string; body: object },
    messages: { saved?: string; failed: string },
  ): Promise<boolean> {
    if (busy) {
      return false;
    }
    const { method, path, body } = request;
    setBusy(kind);
    try {
      await keys.send([path, body], (idempotencyKey) =>
        readerApi(path, { method, body, idempotencyKey }),
      );
      if (messages.saved) {
        toast.success(messages.saved);
      }
      await refresh();
      return true;
    } catch (error) {
      toast.error(errorText(error, messages.failed));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return {
    busy,
    addBookmark: (position: ProgressPosition, label: string) =>
      run(
        "bookmark",
        { method: "POST", path: `/books/${bookId}/bookmarks`, body: { position, label: null } },
        { saved: `Bookmarked ${label}`, failed: "Couldn't add bookmark." },
      ),
    addHighlight: (selection: ReaderSelection, color: HighlightColor) =>
      run(
        "highlight",
        {
          method: "POST",
          path: `/books/${bookId}/highlights`,
          body: highlightBody(selection, color),
        },
        { saved: "Highlight saved", failed: "Couldn't save the highlight." },
      ),
    changeColor: (id: string, color: HighlightColor) =>
      run(
        "highlight",
        { method: "PATCH", path: `/highlights/${id}`, body: { color } },
        { failed: "Couldn't change the highlight color." },
      ),
  };
}
