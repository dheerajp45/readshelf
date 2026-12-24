"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, LogOut, RefreshCw } from "lucide-react";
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
          <div key={row} className="border-b border-r5-border px-4 py-4 last:border-b-0 sm:px-5 lg:px-0">
            <Skeleton className="h-3.5 w-44" />
            <Skeleton className="mt-2 h-3 w-32" />
          </div>
        ))}
      </SettingsPanel>
    );
  }

  if (devicesQuery.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-r5-danger" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="text-[14px] font-medium text-r5-danger">Couldn&apos;t load active devices.</p>
            <p className="mt-0.5 text-[13px] text-r5-danger/90">
              {devicesQuery.error instanceof Error
                ? devicesQuery.error.message
                : "Check your connection, then try again."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void devicesQuery.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!devices || devices.length === 0) {
    return (
      <SettingsPanel>
        <p className="px-4 py-4 text-[13px] text-r5-fg-muted sm:px-5 lg:px-0">
          No signed-in browsers were found. Open Readshelf on another device to see it here.
        </p>
      </SettingsPanel>
    );
  }

  const others = devices.filter((device) => device.id !== selfId);

  return (
    <div>
      {revokeError ? (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2.5 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 text-[13px] text-r5-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{revokeError}</span>
        </div>
      ) : null}
      <SettingsPanel>
        {devices.map((device) => {
          const current = device.id === selfId;
          const isBusy = busyId === device.id;
          return (
            <SettingsRow
              key={device.id}
              label={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="break-words">{device.label}</span>
                  {current ? (
                    <span className="inline-flex h-5 items-center rounded-r5-pill bg-r5-accent-soft px-2 text-[12px] leading-none font-medium text-r5-accent-ink">
                      This browser
                    </span>
                  ) : null}
                </span>
              }
              description={`Last active ${formatDate(device.lastSeenAt)}`}
            >
              {current ? null : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 w-full sm:min-h-8 sm:w-auto"
                  disabled={isBusy}
                  aria-busy={isBusy || undefined}
                  onClick={() => void revoke(device.id)}
                >
                  {isBusy ? (
                    <RefreshCw className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <LogOut className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {isBusy ? "Signing out…" : "Sign out device"}
                </Button>
              )}
            </SettingsRow>
          );
        })}
      </SettingsPanel>
      {others.length === 0 ? (
        <p className="mt-2.5 min-h-6 text-[13px] text-r5-fg-muted">
          No other browsers or devices are signed in to your shelf.
        </p>
      ) : null}
    </div>
  );
}
