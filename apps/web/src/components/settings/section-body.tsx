"use client";

import { ChevronDown, RefreshCw, Trash2, Webhook } from "lucide-react";
import { AccountPanel } from "@/components/settings/account-panel";
import { AnalyticsPanel } from "@/components/settings/analytics-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { DeleteAccountDialog } from "@/components/settings/delete-account-dialog";
import { ExportPanel } from "@/components/settings/export-panel";
import { GoalPanel } from "@/components/settings/goal-panel";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";
import { ReadingPanel } from "@/components/settings/reading-panel";
import type { SettingsSlug } from "@/components/settings/sections";
import { SessionsPanel } from "@/components/settings/sessions-panel";
import { SettingsPanel, SettingsRow } from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/lib/queries";

function DangerZone() {
  const me = useMe();
  return (
    <SettingsPanel>
      <SettingsRow
        label="Delete account"
        description="Permanently deletes your account, uploaded books, reading progress, highlights, bookmarks, notes, and webhooks."
      >
        {me.data ? (
          <DeleteAccountDialog
            email={me.data.user.email}
            triggerIcon={<Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />}
          />
        ) : me.isError ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full sm:min-h-8 sm:w-auto"
            onClick={() => void me.refetch()}
          >
            <RefreshCw strokeWidth={1.75} aria-hidden="true" />
            Couldn&apos;t load. Try again
          </Button>
        ) : (
          <Skeleton className="h-9 w-36" />
        )}
      </SettingsRow>
    </SettingsPanel>
  );
}

/** What sits under a section's title, on the desktop page and on its own phone screen. */
export function SectionBody({ slug }: { slug: SettingsSlug }) {
  switch (slug) {
    case "account":
      return <AccountPanel />;
    case "reading":
      return <ReadingPanel />;
    case "analytics":
      return (
        <div className="grid gap-4">
          <AnalyticsPanel />
          <GoalPanel />
        </div>
      );
    case "appearance":
      return <AppearancePanel />;
    case "export":
      return <ExportPanel />;
    case "devices":
      return (
        <>
          <SessionsPanel />
          <p className="mt-3 text-[13px] leading-[1.55] text-r5-fg-muted">
            <span className="font-medium text-r5-fg">Install Readshelf:</span> in Chrome or Edge,
            choose <span className="text-r5-fg">Install app</span> or{" "}
            <span className="text-r5-fg">Add to Home screen</span>; on iPhone or iPad, use Share,
            then <span className="text-r5-fg">Add to Home Screen</span>. Book files still need
            the network — books aren&apos;t stored offline.
          </p>
        </>
      );
    case "integrations":
      return (
        <details className="group overflow-hidden rounded-r5-lg border border-r5-border bg-r5-surface">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-4 py-4 transition-colors duration-150 hover:bg-r5-muted/40 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:px-5 [&::-webkit-details-marker]:hidden">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-r5-md bg-r5-muted text-r5-fg-muted"
              >
                <Webhook className="size-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-[14px] font-semibold text-r5-fg">Webhooks</p>
                  <span className="text-[12px] text-r5-fg-muted">For developers</span>
                </div>
                <p className="mt-0.5 text-[13px] leading-[1.5] text-r5-fg-muted">
                  Send highlight, bookmark, note, progress, and reading-session events to your
                  own HTTPS endpoint.
                </p>
              </div>
            </div>
            <ChevronDown
              className="size-4 shrink-0 text-r5-fg-muted transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </summary>
          <div className="border-t border-r5-border">
            <IntegrationsPanel />
          </div>
        </details>
      );
    case "danger":
      return <DangerZone />;
  }
}
