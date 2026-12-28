"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, FileText, Table } from "lucide-react";
import { toast } from "sonner";
import { pendingDeletes } from "@/components/reader/reader-pending-deletes";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { copyWhenReady, fetchExport, saveFile } from "@/lib/export";
import type { ExportFormat } from "@/lib/export";

const CHOICES = [
  {
    id: "copy",
    format: "md",
    icon: Copy,
    title: "Copy as Markdown",
    hint: "Then paste into Obsidian, Notion or any notes app",
  },
  {
    id: "md",
    format: "md",
    icon: FileText,
    title: "Download as Markdown",
    hint: "A notes file for Obsidian or Notion",
  },
  {
    id: "csv",
    format: "csv",
    icon: Table,
    title: "Download as CSV",
    hint: "A table for Excel or Google Sheets",
  },
] as const satisfies ReadonlyArray<{ format: ExportFormat; [key: string]: unknown }>;

type Choice = (typeof CHOICES)[number];

/** The three ways to take highlights and notes away, for one book or (bookId null) all of them. */
export function ExportChoices({ bookId }: { bookId: string | null }) {
  const [busy, setBusy] = useState<Choice["id"] | null>(null);
  const [failure, setFailure] = useState<{ choice: Choice; error: unknown } | null>(null);

  async function run(choice: Choice) {
    setBusy(choice.id);
    setFailure(null);
    try {
      // Something just removed (still in its Undo time) must not be in the file
      const request = pendingDeletes.settle().then(() => fetchExport(bookId, choice.format));
      if (choice.id === "copy") {
        await copyWhenReady(request.then(({ file }) => file.text()));
        toast.success("Copied");
      } else {
        const { file, fileName } = await request;
        saveFile(file, fileName);
        toast.success("Download started");
      }
    } catch (error) {
      setFailure({ choice, error });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {CHOICES.map((choice) => {
        const { id, icon: Icon, title, hint } = choice;
        return (
          <button
            key={id}
            type="button"
            disabled={busy !== null}
            aria-busy={busy === id || undefined}
            onClick={() => void run(choice)}
            className="rounded-r5-md border-r5-border-strong bg-r5-surface hover:bg-r5-muted flex min-h-14 w-full items-center gap-3 border px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none disabled:cursor-default disabled:opacity-60 motion-reduce:transition-none"
          >
            <Icon aria-hidden="true" className="text-r5-fg-muted size-4 shrink-0" />
            <span className="min-w-0">
              <span className="text-r5-fg block text-[14px] font-medium">
                {busy === id ? "Preparing…" : title}
              </span>
              <span className="text-r5-fg-muted block text-[13px] leading-[1.4]">{hint}</span>
            </span>
          </button>
        );
      })}
      <p role="status" className="sr-only">
        {busy ? "Preparing your file" : ""}
      </p>
      {failure ? (
        <div
          role="alert"
          className="rounded-r5-md border-r5-danger/25 bg-r5-danger-soft text-r5-danger flex flex-col items-start gap-2.5 border px-3.5 py-3 text-[13px] leading-[1.5]"
        >
          <p>
            {failure.error instanceof Error
              ? failure.error.message
              : "That didn't work. Try again."}
          </p>
          {failure.error instanceof ApiError && failure.error.status === 401 ? (
            <Button asChild variant="outline" size="lg">
              <Link href={`/sign-in?next=${encodeURIComponent(window.location.pathname)}`}>
                Sign in
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => void run(failure.choice)}
            >
              Try again
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
