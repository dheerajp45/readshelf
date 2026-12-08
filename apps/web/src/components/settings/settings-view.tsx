"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DeleteAccountDialog } from "@/components/settings/delete-account-dialog";
import { IntegrationsPanel } from "@/components/settings/integrations-panel";
import { ShowcasePanel } from "@/components/settings/showcase-panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { readStoredDeviceId } from "@/lib/device";
import { formatBytes, formatDate } from "@/lib/format";
import { queryKeys, useDevices, useMe } from "@/lib/queries";

export function SettingsView() {
  const me = useMe();

  return (
    <div className="max-w-2xl">
      <h1 className="font-serif text-[28px] leading-tight font-medium">Settings</h1>

      <Section title="Account" description="Your Google account.">
        {me.data ? (
          <dl className="grid gap-4 text-sm sm:grid-cols-[140px_1fr]">
            <dt className="text-muted-foreground">Name</dt>
            <dd>{me.data.user.name}</dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd className="flex items-center gap-1.5">
              {me.data.user.email}
              {me.data.user.emailVerified ? (
                <span className="text-primary inline-flex items-center gap-1 text-[13px]">
                  <BadgeCheck className="size-4" /> Confirmed
                </span>
              ) : null}
            </dd>
            <dt className="text-muted-foreground">Member since</dt>
            <dd>{formatDate(me.data.user.createdAt)}</dd>
            <dt className="text-muted-foreground">Storage</dt>
            <dd>
              {formatBytes(me.data.library.usedBytes)} of {formatBytes(me.data.library.quotaBytes)}{" "}
              used
            </dd>
          </dl>
        ) : (
          <Skeleton className="h-28 w-full" />
        )}
      </Section>

      <Section
        title="Devices"
        description="Browsers signed in for sync. Revoke one you no longer use (D048)."
      >
        <DevicesList />
      </Section>

      <Section
        title="Install app"
        description="Readshelf can sit on your home screen like an app. Book files still need the network — we don't store PDFs or EPUBs offline."
      >
        <p className="text-muted-foreground text-sm">
          In Chrome or Edge on this device, open the browser menu and choose{" "}
          <span className="text-foreground">Install app</span> or{" "}
          <span className="text-foreground">Add to Home screen</span>. On iPhone/iPad use Share →
          Add to Home Screen.
        </p>
      </Section>

      <Section
        title="Showcase"
        description="Optional public page at /u/your_name. Off until you turn it on; each book is opt-in."
      >
        <ShowcasePanel />
      </Section>

      <Section
        title="Integrations"
        description="Webhooks notify your own HTTPS URL when reading activity happens. Personal API keys are not in V1."
      >
        <IntegrationsPanel />
      </Section>

      <Section
        title="Delete account"
        description="Removes your books, their files, and everything you've saved. This can't be undone."
        danger
      >
        {me.data ? <DeleteAccountDialog email={me.data.user.email} /> : null}
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  danger,
  children,
}: {
  title: string;
  description: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10 border-t pt-8">
      <h2 className={danger ? "text-destructive font-medium" : "font-medium"}>{title}</h2>
      <p className="text-muted-foreground mt-1 mb-6 text-sm">{description}</p>
      {children}
    </section>
  );
}

function DevicesList() {
  const queryClient = useQueryClient();
  const devicesQuery = useDevices();
  const [busyId, setBusyId] = useState<string | null>(null);
  const selfId = readStoredDeviceId();
  const devices = devicesQuery.data;

  async function revoke(id: string) {
    if (busyId) {
      return;
    }
    setBusyId(id);
    try {
      await api(`/devices/${id}`, { method: "DELETE" });
      toast.success("Device revoked.");
      await queryClient.invalidateQueries({ queryKey: queryKeys.devices });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't revoke that device.");
    } finally {
      setBusyId(null);
    }
  }

  if (devicesQuery.isPending) {
    return <Skeleton className="h-20 w-full" />;
  }
  if (devicesQuery.isError) {
    return (
      <p className="text-destructive text-sm">
        {devicesQuery.error instanceof Error
          ? devicesQuery.error.message
          : "Couldn't load devices."}
      </p>
    );
  }
  if (!devices || devices.length === 0) {
    return <p className="text-muted-foreground text-sm">No devices registered yet.</p>;
  }

  return (
    <ul className="divide-y rounded-md border">
      {devices.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-3 text-sm">
          <div className="min-w-0">
            <p className="truncate font-medium">
              {d.label}
              {d.id === selfId ? (
                <span className="text-muted-foreground ml-2 text-xs font-normal">This browser</span>
              ) : null}
            </p>
            <p className="text-muted-foreground text-xs">Last seen {formatDate(d.lastSeenAt)}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busyId === d.id || d.id === selfId}
            onClick={() => void revoke(d.id)}
          >
            {busyId === d.id ? <Loader2 className="animate-spin" /> : null}
            Revoke
          </Button>
        </li>
      ))}
    </ul>
  );
}
