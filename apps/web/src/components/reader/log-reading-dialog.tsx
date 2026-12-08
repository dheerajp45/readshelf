"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from '@/lib/api';
import type { Book } from '@/lib/api';
import { newIdempotencyKey } from "@/lib/idempotency";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";
import { isPdfPosition } from "@/lib/progress";

type Props = {
  book: Book;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPosition: ProgressPosition | null;
  onLogged?: (progress: ProgressPayload) => void;
};

function defaults(book: Book, currentPosition: ProgressPosition | null) {
  if (book.format === "pdf") {
    const p = currentPosition && isPdfPosition(currentPosition) ? currentPosition.page : 1;
    return { page: String(p), percent: "0" };
  }
  return { page: "1", percent: "0" };
}

export function LogReadingDialog({ book, open, onOpenChange, currentPosition, onLogged }: Props) {
  const seed = defaults(book, currentPosition);
  const [page, setPage] = useState(seed.page);
  const [percent, setPercent] = useState(seed.percent);
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [moveBack, setMoveBack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formKey, setFormKey] = useState(0);

  function handleOpenChange(next: boolean) {
    if (next) {
      const d = defaults(book, currentPosition);
      setPage(d.page);
      setPercent(d.percent);
      setMinutes("");
      setNote("");
      setMoveBack(false);
      setFormKey((k) => k + 1);
    }
    onOpenChange(next);
  }

  const loggedBehind = (() => {
    if (!currentPosition) {return false;}
    if (book.format === "pdf" && isPdfPosition(currentPosition)) {
      const n = Number(page);
      return Number.isFinite(n) && n < currentPosition.page;
    }
    return false;
  })();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const body =
        book.format === "pdf"
          ? {
              page: Number(page),
              minutes: minutes ? Number(minutes) : null,
              note: note || null,
              moveCurrentBack: moveBack,
            }
          : {
              percent: Number(percent),
              minutes: minutes ? Number(minutes) : null,
              note: note || null,
              moveCurrentBack: moveBack,
            };
      const result = await api<{
        progress: ProgressPayload;
        behind: boolean;
        movedCurrent: boolean;
      }>(`/books/${book.id}/offline-log`, {
        method: "POST",
        body,
        idempotencyKey: newIdempotencyKey(),
      });
      onLogged?.(result.progress);
      toast.success(
        result.movedCurrent ? "Logged and updated your place" : "Logged (reading place unchanged)",
      );
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the log.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" key={formKey}>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Log reading</DialogTitle>
            <DialogDescription>
              For paper or reading outside this app — not for when the site goes offline.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 grid gap-4">
            {book.format === "pdf" ? (
              <div className="grid gap-2">
                <Label htmlFor="log-page">Page</Label>
                <Input
                  id="log-page"
                  type="number"
                  min={1}
                  max={book.totalPages ?? undefined}
                  required
                  value={page}
                  onChange={(e) => setPage(e.target.value)}
                />
              </div>
            ) : (
              <div className="grid gap-2">
                <Label htmlFor="log-percent">Overall percent</Label>
                <Input
                  id="log-percent"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  required
                  value={percent}
                  onChange={(e) => setPercent(e.target.value)}
                />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="log-minutes">Minutes (optional)</Label>
              <Input
                id="log-minutes"
                type="number"
                min={1}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="log-note">Note (optional)</Label>
              <Input id="log-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
            </div>
            {loggedBehind ? (
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={moveBack} onCheckedChange={(v) => setMoveBack(v === true)} className="mt-0.5" />
                <span>
                  Also move my reading position back to{" "}
                  {book.format === "pdf" ? `page ${page}` : `${percent}%`}
                </span>
              </label>
            ) : null}
          </div>

          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save log"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
