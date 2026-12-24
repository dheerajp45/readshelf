"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, FileText, Loader2, Upload, X } from "lucide-react";
import { R5Banner, useIsMobile } from "@/components/library/library-ui";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
  const isMobile = useIsMobile();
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
          ? "Not added. Only PDF and EPUB files can be uploaded."
          : tooBig
            ? `Not added. This file is ${formatBytes(file.size)}; the limit is ${formatBytes(library.maxFileBytes)}.`
            : undefined,
      };
    });
    setItems((list) => [...list.filter((i) => i.status !== "done"), ...next]);
  }

  function removeItem(id: string) {
    if (running) {
      return;
    }
    setItems((list) => list.filter((item) => item.id !== id));
  }

  function resetForNewFiles() {
    if (running) {
      return;
    }
    setItems([]);
    inputRef.current?.click();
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
    }
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setItems([]);
      setAcknowledged(false);
      setDragging(false);
    }
  }

  const waiting = items.filter((i) => i.status === "waiting").length;
  const doneCount = items.filter((i) => i.status === "done").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const finished =
    items.length > 0 && items.every((i) => i.status === "done" || i.status === "error");
  const remaining = Math.max(0, library.quotaBytes - library.usedBytes);
  const storageFull = remaining === 0 && items.length === 0;

  const title =
    finished && errorCount > 0
      ? `${doneCount} of ${items.length} ${items.length === 1 ? "book" : "books"} added`
      : finished && doneCount > 0
        ? `${doneCount} ${doneCount === 1 ? "book" : "books"} added`
        : "Upload books";

  const description = `PDF or EPUB, up to ${formatBytes(library.maxFileBytes)} each. ${formatBytes(remaining)} of ${formatBytes(library.quotaBytes)} remaining`;

  const body = storageFull ? (
    <div className="grid gap-4">
      <R5Banner tone="danger" icon={<CircleAlert strokeWidth={1.75} />}>
        Your library storage is full. Delete a book you no longer need to make room.
      </R5Banner>
      <div className="grid gap-2">
        <Progress
          value={100}
          size="md"
          tone="danger"
          aria-label="Library storage used"
        />
        <p className="text-[13px] text-r5-fg-muted tabular-nums">
          {formatBytes(library.usedBytes)} of {formatBytes(library.quotaBytes)} used
        </p>
      </div>
    </div>
  ) : (
    <div className="grid gap-4">
      {!(finished && errorCount > 0) ? (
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
            "flex flex-col items-center justify-center gap-3 rounded-r5-lg border-[1.5px] border-dashed px-4 py-8 text-center transition-colors duration-150",
            "focus-visible:border-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none disabled:opacity-60",
            dragging
              ? "border-r5-accent bg-r5-accent-soft/50"
              : "border-r5-border-strong bg-r5-surface hover:bg-r5-muted/50",
          )}
        >
          <span
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-full bg-r5-accent-soft text-r5-accent-ink"
          >
            <Upload className="size-5" strokeWidth={1.75} />
          </span>
          <span className="text-[16px] font-medium text-r5-fg">Drop PDF or EPUB files here</span>
          <span
            className={cn(
              "inline-flex h-8 items-center rounded-r5-md border border-r5-border-strong bg-r5-surface px-3 text-[13px] font-medium text-r5-fg shadow-r5-control",
              isMobile && "h-11 px-4 text-[14px]",
            )}
          >
            Browse files
          </span>
        </button>
      ) : null}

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
        <ul
          className="max-h-64 divide-y divide-r5-border overflow-y-auto rounded-r5-md border border-r5-border bg-r5-surface"
          aria-live="polite"
        >
          {items.map((item) => (
            <li key={item.id} className="p-3">
              <div className="flex items-center gap-2.5">
                <StatusIcon status={item.status} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-r5-fg">
                  {item.file.name}
                </span>
                <span className="shrink-0 text-[12px] text-r5-fg-muted tabular-nums">
                  {formatBytes(item.file.size)}
                </span>
                {item.status === "waiting" && !running ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${item.file.name}`}
                    onClick={() => removeItem(item.id)}
                    className="size-6 shrink-0 text-r5-fg-muted hover:text-r5-fg max-md:size-11"
                  >
                    <X className="size-3.5" strokeWidth={1.75} />
                  </Button>
                ) : null}
              </div>
              {item.status === "error" ? (
                <p role="alert" className="mt-1 pl-[26px] text-[13px] leading-snug text-r5-danger">
                  {item.error}
                </p>
              ) : item.status === "done" ? (
                <p className="mt-1 pl-[26px] text-[13px] leading-snug text-r5-success">
                  Added to your library
                </p>
              ) : item.status !== "waiting" ? (
                <div className="mt-2 pl-[26px]">
                  <Progress
                    value={
                      item.status === "uploading"
                        ? item.percent
                        : item.status === "processing"
                          ? 92
                          : 12
                    }
                    size="md"
                    tone="accent"
                    aria-label={`Upload progress for ${item.file.name}`}
                  />
                  <p className="mt-1 text-[13px] text-r5-fg-muted tabular-nums">
                    {STAGE_LABEL[item.status]}
                    {item.status === "uploading" ? ` ${item.percent}%` : ""}
                  </p>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {!finished ? (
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
            className="text-[13px] leading-[1.45] font-normal text-r5-fg-muted"
          >
            I own these files or have the right to store them. They stay private to my account. A
            valid complaint may remove a file; we&apos;ll email the address on this account.
          </Label>
        </div>
      ) : null}
    </div>
  );

  const btnSize = isMobile ? "lg" : "md";
  const footer = storageFull ? (
    <Button variant="outline" size={btnSize} onClick={() => close(false)}>
      Close
    </Button>
  ) : finished ? (
    <>
      <Button variant="outline" size={btnSize} onClick={resetForNewFiles}>
        Choose other files
      </Button>
      <Button size={btnSize} onClick={() => close(false)}>
        Done
      </Button>
    </>
  ) : (
    <>
      <Button variant="outline" size={btnSize} onClick={() => close(false)} disabled={running}>
        Cancel
      </Button>
      <Button
        size={btnSize}
        onClick={() => void start()}
        disabled={running || waiting === 0 || !acknowledged}
      >
        {running ? <Loader2 className="animate-spin" /> : null}
        {waiting > 1 ? `Upload ${waiting} files` : "Upload"}
      </Button>
    </>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={close}>
        <SheetContent
          side="bottom"
          showCloseButton={!running}
          onInteractOutside={(e) => running && e.preventDefault()}
          onEscapeKeyDown={(e) => running && e.preventDefault()}
          className="gap-0 px-0 pt-0"
        >
          <SheetHeader className="px-4 pt-4 pb-3 pr-12 text-left">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription className="tabular-nums">{description}</SheetDescription>
          </SheetHeader>
          <div className="max-h-[60dvh] overflow-y-auto px-4 pb-4">{body}</div>
          <SheetFooter className={cn("gap-2", !storageFull && "grid grid-cols-2")}>
            {footer}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        size="md"
        className="max-h-[calc(100dvh-32px)] overflow-y-auto"
        showCloseButton={!running}
        onInteractOutside={(e) => running && e.preventDefault()}
        onEscapeKeyDown={(e) => running && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="tabular-nums">{description}</DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatusIcon({ status }: { status: Item["status"] }) {
  if (status === "done") {
    return <Check className="size-4 shrink-0 text-r5-success" strokeWidth={2} />;
  }
  if (status === "error") {
    return <CircleAlert className="size-4 shrink-0 text-r5-danger" strokeWidth={1.75} />;
  }
  if (status === "waiting") {
    return <FileText className="size-4 shrink-0 text-r5-fg-muted" strokeWidth={1.75} />;
  }
  return <Loader2 className="size-4 shrink-0 animate-spin text-r5-fg-muted" strokeWidth={1.75} />;
}
