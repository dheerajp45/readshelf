"use client";

import { useSyncExternalStore } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DELETED_TEXT, pendingDeletes } from "./reader-pending-deletes";

/** Undo for the latest delete. Lives in the page, so it also works inside an open sheet. */
export function ReaderUndoBar({ className }: { className?: string }) {
  const waiting = useSyncExternalStore(
    pendingDeletes.subscribe,
    pendingDeletes.getWaiting,
    pendingDeletes.getWaiting,
  );
  const last = waiting.at(-1);
  return (
    <div role="status" className={className}>
      {last ? (
        <div className="reader-undo">
          <span>{DELETED_TEXT[last.kind]}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => pendingDeletes.undo(last.id)}
          >
            <Undo2 />
            Undo
          </Button>
        </div>
      ) : null}
    </div>
  );
}
