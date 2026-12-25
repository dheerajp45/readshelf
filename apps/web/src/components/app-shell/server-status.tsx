"use client";

import { CloudOff, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown above the page while the first answer is slow. */
export function WakingNotice({ className = "" }: { className?: string }) {
  return (
    <p
      role="status"
      className={`rounded-r5-md border-r5-border bg-r5-muted text-r5-fg flex items-start gap-2.5 border px-4 py-3 text-[14px] leading-[1.5] ${className}`}
    >
      <Loader2
        className="text-r5-fg-muted mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span>The server is waking up. This can take up to a minute.</span>
    </p>
  );
}

/** Replaces the page while the session can't be checked. The caller keeps retrying. */
export function ServerOutage({
  kind,
  retrying,
  onRetry,
}: {
  kind: "waking" | "unreachable";
  retrying: boolean;
  onRetry: () => void;
}) {
  const waking = kind === "waking";
  return (
    <section className="mx-auto flex max-w-[480px] flex-col items-center py-16 text-center lg:py-24">
      <span
        aria-hidden="true"
        className="bg-r5-muted text-r5-fg-muted inline-flex size-12 items-center justify-center rounded-full"
      >
        {waking ? (
          <Loader2 className="size-5 animate-spin motion-reduce:animate-none" strokeWidth={1.75} />
        ) : (
          <CloudOff className="size-5" strokeWidth={1.75} />
        )}
      </span>
      <div role="status">
        <h1 className="text-r5-fg mt-4 text-[18px] leading-[1.3] font-semibold tracking-[-0.01em]">
          {waking ? "Readshelf is waking up" : "Readshelf can't be reached"}
        </h1>
        <p className="text-r5-fg-muted mt-1.5 max-w-[42ch] text-[14px] leading-[1.55]">
          {waking
            ? "The server sleeps when nobody is reading. It can take up to a minute to start."
            : "Check your internet connection. If it's working, the problem is on our side."}{" "}
          This page keeps trying, and you&apos;re not signed out.
        </p>
      </div>
      <Button type="button" variant="outline" size="lg" className="mt-6" onClick={onRetry}>
        <RefreshCw
          className={retrying ? "animate-spin motion-reduce:animate-none" : undefined}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        Try again
      </Button>
    </section>
  );
}
