"use client";

import { BadgeCheck, CircleAlert } from "lucide-react";
import { ShowcasePanel } from "@/components/settings/showcase-panel";
import {
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBytes, formatDate } from "@/lib/format";
import { useMe } from "@/lib/queries";

export function AccountPanel() {
  const me = useMe();

  if (me.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading account">
        <SettingsPanel>
          {[0, 1, 2].map((row) => (
            <div key={row} className="border-b px-5 py-4 last:border-b-0 sm:px-6">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-2 h-3.5 w-52" />
            </div>
          ))}
        </SettingsPanel>
        <Skeleton className="mt-8 h-40 w-full rounded-lg" />
      </div>
    );
  }

  if (me.isError) {
    return (
      <SettingsPanel>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[15px] font-medium">Couldn&apos;t load your account</p>
              <p className="text-muted-foreground mt-0.5 text-[13.5px]">
                {me.error instanceof Error
                  ? me.error.message
                  : "Check your connection and try again."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-4"
            onClick={() => void me.refetch()}
          >
            Retry
          </Button>
        </div>
      </SettingsPanel>
    );
  }

  const { user, library } = me.data;
  const usedPercent = library.quotaBytes
    ? Math.min(100, Math.round((library.usedBytes / library.quotaBytes) * 100))
    : 0;

  return (
    <div className="space-y-8">
      <SettingsPanel>
        <SettingsRow
          label="Google account"
          description="Sign-in is handled by Google. Readshelf never sees a password."
        >
          <span className="border-border bg-secondary/50 inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-[13px] font-medium">
            <BadgeCheck className="size-4" aria-hidden="true" />
            Connected with Google
          </span>
        </SettingsRow>

        <SettingsRow
          label="Display name"
          description="Shown on your reading profile and optional public shelf."
        >
          <p className="text-[14.5px] font-medium break-words sm:text-right">{user.name}</p>
        </SettingsRow>

        <SettingsRow
          label="Email"
          description={
            user.emailVerified
              ? "Verified with Google. Uploads are enabled."
              : "Not verified yet. Sign in again with Google to restore uploads."
          }
        >
          <p className="text-[14.5px] break-all sm:text-right">{user.email}</p>
        </SettingsRow>

        <SettingsRow label="Member since">
          <p className="text-muted-foreground text-[14px] sm:text-right">
            {formatDate(user.createdAt)}
          </p>
        </SettingsRow>

        <SettingsRow
          label="Storage"
          description={`${library.bookCount} ${library.bookCount === 1 ? "book" : "books"} on your shelf.`}
        >
          <div className="w-full sm:w-52">
            <Progress value={usedPercent} aria-label="Library storage used" />
            <p className="text-muted-foreground mt-2 text-[13px] tabular-nums">
              {formatBytes(library.usedBytes)} of {formatBytes(library.quotaBytes)} used
            </p>
          </div>
        </SettingsRow>
      </SettingsPanel>

      <div>
        <h3 className="font-serif text-[18px] font-medium">Public shelf</h3>
        <p className="text-muted-foreground mt-1 mb-4 max-w-[56ch] text-[14px] leading-[1.55]">
          Your shelf is private unless you turn this on. Sharing shows only the books you choose,
          their covers, and reading progress. Notes and highlights stay private.
        </p>
        <ShowcasePanel />
      </div>
    </div>
  );
}
