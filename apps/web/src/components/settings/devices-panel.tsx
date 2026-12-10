"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Loader2 } from "lucide-react";
import {
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { readStoredDeviceId } from "@/lib/device";
import { formatDate } from "@/lib/format";
import { queryKeys, useDevices } from "@/lib/queries";

export function DevicesPanel() {
  const queryClient = useQueryClient();
  const devicesQuery = useDevices();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const selfId = readStoredDeviceId();
  const devices = devicesQuery.data;

  async function revoke(id: string) {
    if (busyId) {
      return;
    }
    setBusyId(id);
    setRevokeError(null);
    try {
      await api(`/devices/${id}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: queryKeys.devices });
    } catch (error) {
      setRevokeError(
        error instanceof Error ? error.message : "Couldn't sign out that device. Try again.",
      );
    } finally {
      setBusyId(null);
    }
  }

  if (devicesQuery.isPending) {
    return (
      <SettingsPanel>
        {[0, 1].map((row) => (
          <div key={row} className="border-b px-5 py-4 last:border-b-0 sm:px-6">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="mt-2 h-3.5 w-32" />
          </div>
        ))}
      </SettingsPanel>
    );
  }

  if (devicesQuery.isError) {
    return (
      <SettingsPanel>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[15px] font-medium">Couldn&apos;t load active devices</p>
              <p className="text-muted-foreground mt-0.5 text-[13.5px]">
                {devicesQuery.error instanceof Error
                  ? devicesQuery.error.message
                  : "Check your connection and try again."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-4"
            onClick={() => void devicesQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      </SettingsPanel>
    );
  }

  if (!devices || devices.length === 0) {
    return (
      <SettingsPanel>
        <p className="text-muted-foreground px-5 py-4 text-[13.5px] sm:px-6">
          No signed-in browsers were found. Open Readshelf on another device to see it here.
        </p>
      </SettingsPanel>
    );
  }

  const others = devices.filter((device) => device.id !== selfId);

  return (
    <div>
      {revokeError ? (
        <p
          role="alert"
          className="text-destructive border-destructive/30 bg-destructive/5 mb-3 rounded-md border px-4 py-3 text-[13.5px]"
        >
          {revokeError}
        </p>
      ) : null}
      <SettingsPanel>
        {devices.map((device) => {
          const current = device.id === selfId;
          return (
            <SettingsRow
              key={device.id}
              label={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="break-words">{device.label}</span>
                  {current ? (
                    <span className="border-border bg-secondary/60 inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[12px] font-medium">
                      <span className="bg-brand-accent size-1.5 rounded-full" aria-hidden="true" />
                      This browser
                    </span>
                  ) : null}
                </span>
              }
              description={`Last active ${formatDate(device.lastSeenAt)}`}
            >
              {current ? (
                <p className="text-muted-foreground text-[13px] sm:text-right">
                  You can&apos;t sign out this browser here.
                </p>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full px-4 sm:w-auto"
                  disabled={busyId === device.id}
                  onClick={() => void revoke(device.id)}
                >
                  {busyId === device.id ? <Loader2 className="animate-spin" /> : null}
                  Sign out device
                </Button>
              )}
            </SettingsRow>
          );
        })}
      </SettingsPanel>
      {others.length === 0 ? (
        <p className="text-muted-foreground mt-2 min-h-6 text-[13px]">
          No other browsers or devices are signed in to your shelf.
        </p>
      ) : null}
    </div>
  );
}
