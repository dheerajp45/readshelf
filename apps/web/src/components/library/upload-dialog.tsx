"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, CircleSlash, FileText, Loader2, RefreshCw, Upload, X } from "lucide-react";
import { toast } from "sonner";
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
import { describeUploadError, releaseUpload, uploadBook } from "@/lib/upload";
import type { UploadProblem, UploadStage } from "@/lib/upload";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  file: File;
  status: "waiting" | UploadStage | "done" | "error" | "cancelled";
  percent: number;
  problem?: UploadProblem;
};

const isActive = (item: Item) =>
  item.status === "requesting" || item.status === "uploading" || item.status === "processing";

function stageText(item: Item): string {
  if (item.status === "uploading") {
    const sent = formatBytes((item.file.size * item.percent) / 100);
    return `Uploading… ${item.percent}% (${sent} of ${formatBytes(item.file.size)})`;
  }
  return item.status === "processing" ? "Sent. Checking the file…" : "Preparing…";
}

/** The browser's own "Leave site?" question, while files are being sent. */
function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault();
}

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
  // The upload loop outlives a render, so it reads the latest list from here.
  const itemsRef = useRef<Array<Item>>([]);
  const runningRef = useRef(false);
  const activeRef = useRef<{ id: string; controller: AbortController } | null>(null);
  const onScreenRef = useRef(false);

  useEffect(() => {
    onScreenRef.current = true;
    return () => {
      onScreenRef.current = false;
    };
  }, []);

  function changeItems(change: (list: Array<Item>) => Array<Item>) {
    itemsRef.current = change(itemsRef.current);
    setItems(itemsRef.current);
  }

  const update = (id: string, patch: Partial<Item>) =>
    changeItems((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item)));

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
        problem: !supported
          ? { message: "Not added. Only PDF and EPUB files can be uploaded.", canRetry: false }
          : tooBig
            ? {
                message: `Not added. This file is ${formatBytes(file.size)}; the limit is ${formatBytes(library.maxFileBytes)}.`,
                canRetry: false,
              }
            : undefined,
      };
    });
    changeItems((list) => [...list.filter((i) => i.status !== "done"), ...next]);
  }

  function removeItem(id: string) {
    if (running) {
      return;
    }
    changeItems((list) => list.filter((item) => item.id !== id));
  }

  function resetForNewFiles() {
    if (running) {
      return;
    }
    clearItems();
    inputRef.current?.click();
  }

  async function start() {
    if (runningRef.current || !acknowledged) {
      return;
    }
    runningRef.current = true;
    setRunning(true);
    const releaseUnsent = () => {
      for (const item of itemsRef.current) {
        if (item.status !== "done" && item.status !== "processing") {
          releaseUpload(item.file);
        }
      }
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    window.addEventListener("pagehide", releaseUnsent);
    // One at a time: keeps quota checks honest and progress readable
    for (;;) {
      const item = itemsRef.current.find((entry) => entry.status === "waiting");
      if (!item) {
        break;
      }
      const controller = new AbortController();
      activeRef.current = { id: item.id, controller };
      try {
        await uploadBook(
          item.file,
          (stage, percent) => update(item.id, { status: stage, percent }),
          controller.signal,
        );
        update(item.id, { status: "done", percent: 100 });
      } catch (error) {
        if (controller.signal.aborted) {
          releaseUpload(item.file);
        }
        update(item.id, {
          status: controller.signal.aborted ? "cancelled" : "error",
          problem: describeUploadError(error),
        });
      }
      activeRef.current = null;
      void queryClient.invalidateQueries({ queryKey: queryKeys.books });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      void queryClient.invalidateQueries({ queryKey: ["activity-books"] });
    }
    window.removeEventListener("beforeunload", warnBeforeLeaving);
    window.removeEventListener("pagehide", releaseUnsent);
    runningRef.current = false;
    setRunning(false);
    if (!onScreenRef.current) {
      // The reader went to another page meanwhile, so say how it ended there.
      const added = itemsRef.current.filter((item) => item.status === "done").length;
      const failed = itemsRef.current.filter((item) => item.status === "error").length;
      if (failed > 0) {
        toast.error(`${failed} ${failed === 1 ? "book wasn't" : "books weren't"} added. Open Upload book to try again.`);
      } else if (added > 0) {
        toast.success(`${added} ${added === 1 ? "book" : "books"} added to your library.`);
      }
    }
  }

  function retry(id: string) {
    update(id, { status: "waiting", percent: 0, problem: undefined });
    void start();
  }

  /** Forget the list, and give back the space that failed files still hold. */
  function clearItems() {
    itemsRef.current.forEach((item) => releaseUpload(item.file));
    changeItems(() => []);
  }

  function cancelItem(id: string) {
    if (activeRef.current?.id === id) {
      activeRef.current.controller.abort();
    } else {
      update(id, { status: "cancelled", problem: { message: "Cancelled. Nothing was added.", canRetry: true } });
    }
  }

  /** Stop everything not yet sent. A file being checked is already with the server. */
  function cancelAll() {
    for (const item of itemsRef.current) {
      if (item.status === "waiting" || item.status === "requesting" || item.status === "uploading") {
        cancelItem(item.id);
      }
    }
  }

  function close(nextOpen: boolean) {
    if (running) {
      return;
    }
    onOpenChange(nextOpen);
    if (!nextOpen) {
      clearItems();
      setAcknowledged(false);
      setDragging(false);
    }
  }

  const waiting = items.filter((i) => i.status === "waiting").length;
  const doneCount = items.filter((i) => i.status === "done").length;
  const active = items.find(isActive);
  const canCancel = waiting > 0 || (active !== undefined && active.status !== "processing");
  const finished = items.length > 0 && waiting === 0 && !active;
  const failedCount = finished ? items.length - doneCount : 0;
  const remaining = Math.max(0, library.quotaBytes - library.usedBytes);
  const storageFull = remaining === 0 && items.length === 0;

  const title =
    finished && failedCount > 0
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
      {!(finished && failedCount > 0) ? (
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
                {item.status === "waiting" ||
                item.status === "requesting" ||
                item.status === "uploading" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`${running ? "Cancel" : "Remove"} ${item.file.name}`}
                    onClick={() => (running ? cancelItem(item.id) : removeItem(item.id))}
                    className="size-6 shrink-0 text-r5-fg-muted hover:text-r5-fg max-md:size-11"
                  >
                    <X className="size-3.5" strokeWidth={1.75} />
                  </Button>
                ) : null}
              </div>
              {item.problem ? (
                <div className="mt-1 pl-[26px] text-[13px] leading-snug">
                  <p
                    role={item.status === "error" ? "alert" : undefined}
                    className={item.status === "error" ? "text-r5-danger" : "text-r5-fg-muted"}
                  >
                    {item.problem.message}
                  </p>
                  {item.problem.canRetry || item.problem.connectGoogle ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {item.problem.connectGoogle ? (
                        <Button variant="outline" size="sm" className="max-md:h-11" asChild>
                          <Link href="/settings/account">Open Settings</Link>
                        </Button>
                      ) : null}
                      {item.problem.canRetry ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="max-md:h-11"
                          aria-label={`Try again: ${item.file.name}`}
                          onClick={() => retry(item.id)}
                        >
                          <RefreshCw strokeWidth={1.75} /> Try again
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : item.status === "done" ? (
                <p className="mt-1 pl-[26px] text-[13px] leading-snug text-r5-success">
                  Added to your library
                </p>
              ) : isActive(item) ? (
                <div className="mt-2 pl-[26px]">
                  <Progress
                    value={item.percent}
                    size="md"
                    tone="accent"
                    aria-label={`Upload progress for ${item.file.name}`}
                  />
                  <p className="mt-1 text-[13px] text-r5-fg-muted tabular-nums">{stageText(item)}</p>
                </div>
              ) : running ? (
                <p className="mt-1 pl-[26px] text-[13px] text-r5-fg-muted">Waiting</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {/* Stages only: reading out every percent would never stop. */}
      <p role="status" className="sr-only">
        {active
          ? `${active.status === "processing" ? "Checking" : "Uploading"} ${active.file.name}`
          : finished && doneCount > 0
            ? `${doneCount} ${doneCount === 1 ? "book" : "books"} added`
            : ""}
      </p>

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
      <Button
        variant="outline"
        size={btnSize}
        onClick={() => (running ? cancelAll() : close(false))}
        disabled={running && !canCancel}
      >
        {running ? "Cancel upload" : "Cancel"}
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
  if (status === "cancelled") {
    return <CircleSlash className="size-4 shrink-0 text-r5-fg-muted" strokeWidth={1.75} />;
  }
  if (status === "waiting") {
    return <FileText className="size-4 shrink-0 text-r5-fg-muted" strokeWidth={1.75} />;
  }
  return <Loader2 className="size-4 shrink-0 animate-spin text-r5-fg-muted" strokeWidth={1.75} />;
}
