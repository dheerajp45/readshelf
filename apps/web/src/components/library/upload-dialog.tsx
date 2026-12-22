"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, FileText, Loader2, Upload } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import type { Me } from "@/lib/api";
import { formatBytes } from "@/lib/format";
import { queryKeys } from "@/lib/queries";
import { uploadBook } from "@/lib/upload";
import type { UploadStage } from "@/lib/upload";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  file: File;
  status: "waiting" | UploadStage | "done" | "error";
  percent: number;
  error?: string;
};

const STAGE_LABEL: Record<Item["status"], string> = {
  waiting: "Waiting",
  requesting: "Preparing…",
  uploading: "Uploading…",
  processing: "Checking the file…",
  done: "Added",
  error: "Not added",
};

export function UploadDialog({
  open,
  onOpenChange,
  library,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  library: Me["library"];
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Array<Item>>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  function addFiles(files: FileList | Array<File>) {
    const next: Array<Item> = Array.from(files).map((file) => {
      const lower = file.name.toLowerCase();
      const supported = lower.endsWith(".pdf") || lower.endsWith(".epub");
      const tooBig = file.size > library.maxFileBytes;
      return {
        id: crypto.randomUUID(),
        file,
        status: supported && !tooBig ? "waiting" : "error",
        percent: 0,
        error: !supported
          ? "Only PDF and EPUB files can be uploaded."
          : tooBig
            ? `This file is ${formatBytes(file.size)}; the limit is ${formatBytes(library.maxFileBytes)}.`
            : undefined,
      };
    });
    setItems((list) => [...list.filter((i) => i.status !== "done"), ...next]);
  }

  async function start() {
    if (running || !acknowledged) {
      return;
    }
    setRunning(true);
    // One at a time: keeps quota checks honest and progress readable
    for (const item of items) {
      if (item.status !== "waiting") {
        continue;
      }
      try {
        await uploadBook(item.file, (stage, percent) =>
          update(item.id, { status: stage, percent }),
        );
        update(item.id, { status: "done", percent: 100 });
      } catch (error) {
        update(item.id, {
          status: "error",
          error: error instanceof Error ? error.message : "Upload failed.",
        });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.books });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      void queryClient.invalidateQueries({ queryKey: ["activity-books"] });
    }
    setRunning(false);
  }

  function close(nextOpen: boolean) {
    if (running) {
      return;
    } // don't lose an upload in flight
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setItems([]);
      setAcknowledged(false);
    }
  }

  const waiting = items.filter((i) => i.status === "waiting").length;
  const finished =
    items.length > 0 && items.every((i) => i.status === "done" || i.status === "error");
  const remaining = Math.max(0, library.quotaBytes - library.usedBytes);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="library-dialog sm:max-w-lg"
        showCloseButton={!running}
        onInteractOutside={(e) => running && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="font-serif text-xl font-medium">Upload books</DialogTitle>
          <DialogDescription>
            PDF or EPUB, up to {formatBytes(library.maxFileBytes)} each. {formatBytes(remaining)} of
            space left.
          </DialogDescription>
        </DialogHeader>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!running) {
              addFiles(e.dataTransfer.files);
            }
          }}
          disabled={running}
          className={cn(
            "flex flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-8 text-center transition-colors duration-150",
            "focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none disabled:opacity-60",
            dragging ? "border-brand-accent bg-brand-accent/10" : "hover:bg-muted/60",
          )}
        >
          <Upload className="text-muted-foreground size-5" />
          <span className="text-sm">
            <span className="text-primary">Choose files</span> or drop them here
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          aria-label="Choose books to upload"
          tabIndex={-1}
          disabled={running}
          accept=".pdf,.epub,application/pdf,application/epub+zip"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) {
              addFiles(e.target.files);
            }
            e.target.value = "";
          }}
        />

        {items.length > 0 ? (
          <ul className="grid max-h-64 gap-3 overflow-y-auto" aria-live="polite">
            {items.map((item) => (
              <li key={item.id} className="rounded-md border px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <StatusIcon status={item.status} />
                  <span className="min-w-0 flex-1 truncate text-sm">{item.file.name}</span>
                  <span className="text-muted-foreground shrink-0 text-[13px]">
                    {formatBytes(item.file.size)}
                  </span>
                </div>
                {item.status === "error" ? (
                  <p role="alert" className="text-destructive mt-1.5 pl-6.5 text-[13px]">
                    {item.error}
                  </p>
                ) : item.status !== "waiting" && item.status !== "done" ? (
                  <div className="mt-2 pl-6.5">
                    <Progress
                      value={item.status === "uploading" ? item.percent : null}
                      className="h-1"
                    />
                    <p className="text-muted-foreground mt-1 text-[13px]">
                      {STAGE_LABEL[item.status]}
                      {item.status === "uploading" ? ` ${item.percent}%` : ""}
                    </p>
                  </div>
                ) : item.status === "done" ? (
                  <p className="text-muted-foreground mt-2 text-sm">Added to your library</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex items-start gap-2.5">
          <Checkbox
            id="rights"
            checked={acknowledged}
            onCheckedChange={(v) => setAcknowledged(v === true)}
            disabled={running}
            className="mt-0.5"
          />
          <Label
            htmlFor="rights"
            className="text-muted-foreground text-sm leading-snug font-normal"
          >
            I own these files or have the right to store them. They stay private to my account. A
            valid complaint may remove a file; we&apos;ll email the address on this account.
          </Label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={running}>
            {finished ? "Done" : "Cancel"}
          </Button>
          <Button onClick={start} disabled={running || waiting === 0 || !acknowledged}>
            {running ? <Loader2 className="animate-spin" /> : null}
            {waiting > 1 ? `Upload ${waiting} files` : "Upload"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusIcon({ status }: { status: Item["status"] }) {
  if (status === "done") {
    return <Check className="text-primary size-4 shrink-0" />;
  }
  if (status === "error") {
    return <CircleAlert className="text-destructive size-4 shrink-0" />;
  }
  if (status === "waiting") {
    return <FileText className="text-muted-foreground size-4 shrink-0" />;
  }
  return <Loader2 className="text-muted-foreground size-4 shrink-0 animate-spin" />;
}
