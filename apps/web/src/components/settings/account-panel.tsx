"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, LogOut, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { ShowcasePanel } from "@/components/settings/showcase-panel";
import { SecurityPanel } from "@/components/settings/security-panel";
import {
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "@/lib/auth-client";
import { formatBytes, formatDate } from "@/lib/format";
import { useMe } from "@/lib/queries";

export function AccountPanel() {
  const me = useMe();
  const router = useRouter();
  const queryClient = useQueryClient();

  async function signOut() {
    await authClient.signOut();
    queryClient.clear();
    router.replace("/");
  }

  if (me.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading account">
        <SettingsPanel>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="border-b border-r5-border px-4 py-4 last:border-b-0 sm:px-5 lg:px-0">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="mt-2 h-3 w-52" />
            </div>
          ))}
        </SettingsPanel>
        <Skeleton className="mt-8 h-32 w-full rounded-r5-lg" />
      </div>
    );
  }

  if (me.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-r5-danger" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="text-[14px] font-medium text-r5-danger">Couldn&apos;t load your account.</p>
            <p className="mt-0.5 text-[13px] text-r5-danger/90">
              {me.error instanceof Error
                ? me.error.message
                : "Check your connection, then try again."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void me.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  const { user, library } = me.data;
  const usedPercent = library.quotaBytes
    ? Math.min(100, Math.round((library.usedBytes / library.quotaBytes) * 100))
    : 0;
  const maxFileMb = Math.round(library.maxFileBytes / (1024 * 1024));
  const storageTone = usedPercent >= 95 ? "danger" : usedPercent >= 80 ? "warning" : "accent";

  return (
    <div className="space-y-10">
      <SettingsPanel>
        <SettingsRow
          label="Display name"
          description="Shown on your reading profile and optional public shelf."
        >
          <p className="text-[14px] font-medium break-words text-r5-fg sm:text-right">{user.name}</p>
        </SettingsRow>

        <SettingsRow
          label="Email"
          description={
            user.emailVerified
              ? "Verified. Uploads are enabled."
              : "Not verified yet. Connect Google in Sign-in methods below to verify this email and enable uploads."
          }
        >
          <p className="text-[14px] break-all text-r5-fg sm:text-right">{user.email}</p>
        </SettingsRow>

        <SettingsRow label="Member since">
          <p className="text-[14px] text-r5-fg-muted sm:text-right">
            {formatDate(user.createdAt)}
          </p>
        </SettingsRow>

        <SettingsRow
          label="Storage"
          description={`${library.bookCount} ${library.bookCount === 1 ? "book" : "books"} on your shelf. Up to ${maxFileMb} MB per file.`}
        >
          <div className="w-full sm:w-56">
            <Progress
              value={usedPercent}
              size="md"
              tone={storageTone}
              aria-label="Library storage used"
            />
            <p className="mt-2 text-[13px] text-r5-fg-muted tabular-nums">
              {formatBytes(library.usedBytes)} of {formatBytes(library.quotaBytes)} used
            </p>
          </div>
        </SettingsRow>

        {/* The account menu lives in the desktop top bar only, so small screens sign out here. */}
        <SettingsRow className="lg:hidden" label="Sign out" description="Signs you out on this browser.">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full sm:min-h-8 sm:w-auto"
            onClick={() => void signOut()}
          >
            <LogOut strokeWidth={1.75} aria-hidden="true" />
            Sign out
          </Button>
        </SettingsRow>
      </SettingsPanel>

      <div>
        <h3 className="font-sans text-[14px] font-semibold text-r5-fg">Sign-in methods</h3>
        <p className="mt-1 mb-4 max-w-[60ch] text-[13px] leading-[1.55] text-r5-fg-muted">
          Use email and password, Google, or both — same shelf either way.
        </p>
        <SecurityPanel />
      </div>

      <div>
        <h3 className="font-sans text-[14px] font-semibold text-r5-fg">Public shelf</h3>
        <p className="mt-1 mb-4 max-w-[60ch] text-[13px] leading-[1.55] text-r5-fg-muted">
          Your shelf is private unless you turn this on. Sharing shows only the books you choose,
          their covers, and reading progress. Notes and highlights stay private.
        </p>
        <ShowcasePanel />
      </div>
    </div>
  );
}
