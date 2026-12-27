import { toast } from "sonner";
import { newIdempotencyKey } from "@/lib/idempotency";
import { errorText, readerApi } from "./reader-api";

export type AnnotationKind = "highlights" | "bookmarks" | "notes";
export type PendingDelete = { bookId: string; kind: AnnotationKind; id: string; key: string };

/** How long Undo stays available before the delete is sent. */
export const UNDO_MS = 8000;

export const DELETED_TEXT: Record<AnnotationKind, string> = {
  highlights: "Highlight removed",
  bookmarks: "Bookmark removed",
  notes: "Note deleted",
};

/**
 * Deletes wait here so Undo can bring the exact item back (same id, date and linked notes).
 * Waiting and in-flight items are hidden everywhere; a failed delete shows the item again.
 */
class PendingDeletes {
  private waiting: ReadonlyArray<PendingDelete> = [];
  private hidden: ReadonlySet<string> = new Set();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly listeners = new Set<() => void>();
  private readonly sending = new Set<Promise<void>>();
  onDeleted: ((item: PendingDelete) => void) | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getWaiting = () => this.waiting;
  getHidden = () => this.hidden;

  add(item: Omit<PendingDelete, "key">) {
    if (this.hidden.has(item.id)) {
      return;
    }
    const entry = { ...item, key: newIdempotencyKey() };
    this.waiting = [...this.waiting, entry];
    this.hidden = new Set(this.hidden).add(item.id);
    this.timers.set(
      item.id,
      setTimeout(() => void this.commit(entry), UNDO_MS),
    );
    this.changed();
  }

  undo(id: string) {
    this.release(id);
    this.show(id);
  }

  /** Leaving the reader: send everything now. */
  flush() {
    this.waiting.forEach((item) => void this.commit(item));
  }

  /** Send everything now and wait, so a file made next can't hold a removed item. */
  settle(): Promise<unknown> {
    this.flush();
    return Promise.all(this.sending);
  }

  private commit(item: PendingDelete) {
    const request = this.send(item);
    this.sending.add(request);
    void request.finally(() => this.sending.delete(request));
    return request;
  }

  private async send(item: PendingDelete) {
    this.release(item.id);
    this.changed();
    try {
      await readerApi(`/${item.kind}/${item.id}`, {
        method: "DELETE",
        idempotencyKey: item.key,
        keepalive: true,
      });
      this.onDeleted?.(item);
    } catch (error) {
      if ((error as { status?: unknown } | null)?.status === 404) {
        this.onDeleted?.(item); // already gone
      } else {
        toast.error(errorText(error, "Couldn't delete that. Try again."));
      }
    }
    this.show(item.id);
  }

  private release(id: string) {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.waiting = this.waiting.filter((item) => item.id !== id);
  }

  private show(id: string) {
    const hidden = new Set(this.hidden);
    hidden.delete(id);
    this.hidden = hidden;
    this.changed();
  }

  private changed() {
    this.listeners.forEach((listener) => listener());
  }
}

export const pendingDeletes = new PendingDeletes();
