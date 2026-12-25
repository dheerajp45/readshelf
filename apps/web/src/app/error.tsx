"use client";

import Link from "next/link";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <div className="bg-r5-bg text-r5-fg flex min-h-dvh flex-col">
      <header className="border-r5-border bg-r5-surface shrink-0 border-b">
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6">
          <Brand href="/" className="min-h-11 px-1" />
          <ThemeToggle showLabel className="min-h-11 sm:min-h-9" />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:min-h-[728px] sm:px-6">
        <div
          role="alert"
          className="flex w-full max-w-[480px] flex-col items-center text-center [text-wrap:balance]"
        >
          <span
            aria-hidden="true"
            className="bg-r5-muted text-r5-fg-muted inline-flex size-11 items-center justify-center rounded-full"
          >
            <CircleAlert className="size-5" strokeWidth={1.75} />
          </span>
          <h1 className="text-r5-fg mt-4 font-sans text-[18px] leading-[1.3] font-semibold tracking-[-0.01em]">
            This page didn&apos;t load
          </h1>
          <p className="text-r5-fg-muted mt-1.5 max-w-[40ch] text-[14px] leading-[1.55]">
            Something went wrong on our side. Try again in a moment.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button type="button" className="min-h-11 sm:min-h-9" onClick={() => retry()}>
              <RefreshCw />
              Try again
            </Button>
            <Button variant="outline" className="min-h-11 sm:min-h-9" asChild>
              <Link href="/library">Go to your library</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
