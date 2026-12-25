"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Loader2, LogOut, RefreshCw } from "lucide-react";
import { SettingsPanel, SettingsRow } from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";
import type { AccountSession } from "@/lib/api";
import { formatDate } from "@/lib/format";

const sessionsQueryKey = ["account-sessions"] as const;

/** Browsers signed in to this account. Signing one out really ends its session (G1). */
export function SessionsPanel() {
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: sessionsQueryKey,
    queryFn: async () =>
      (await api<{ sessions: Array<AccountSession> }>("/account/sessions")).sessions,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);

  async function endSession(session: AccountSession) {
    if (busyId) {
      return;
    }
    setBusyId(session.id);
    setError(null);
    setNotice(null);
    try {
      await api<void>(`/account/sessions/${session.id}`, { method: "DELETE" });
    } catch (error_) {
      // 404: that browser was already signed out, which is what was asked for.
      if (!(error_ instanceof ApiError && error_.status === 404)) {
        setBusyId(null);
        setError(
          `${session.label} is still signed in. ${
            error_ instanceof Error ? error_.message : "Try again."
          }`,
        );
        return;
      }
    }
    queryClient.setQueryData<Array<AccountSession>>(sessionsQueryKey, (rows) =>
      rows?.filter((row) => row.id !== session.id),
    );
    setBusyId(null);
    setNotice(`${session.label} was signed out.`);
    // The pressed button is gone, so keep keyboard focus nearby.
    noticeRef.current?.focus({ preventScroll: true });
    void queryClient.invalidateQueries({ queryKey: sessionsQueryKey });
  }

  if (sessions.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading signed-in browsers">
        <SettingsPanel>
          {[0, 1].map((row) => (
            <div
              key={row}
              className="border-r5-border border-b px-4 py-4 last:border-b-0 sm:px-5 lg:px-0"
            >
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="mt-2 h-3 w-32" />
            </div>
          ))}
        </SettingsPanel>
      </div>
    );
  }

  if (!sessions.data) {
    return (
      <div
        role="alert"
        className="rounded-r5-md border-r5-danger/25 bg-r5-danger-soft flex flex-col gap-3 border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert
            className="text-r5-danger mt-0.5 size-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div>
            <p className="text-r5-danger text-[14px] font-medium">
              Couldn&apos;t load your signed-in browsers.
            </p>
            <p className="text-r5-danger mt-0.5 text-[13px]">{sessions.error?.message}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void sessions.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  const rows = sessions.data;
  const onlyThisBrowser = rows.every((session) => session.current);

  return (
    <div>
      {error ? (
        <div
          role="alert"
          className="rounded-r5-md border-r5-danger/25 bg-r5-danger-soft text-r5-danger mb-3 flex items-start gap-2.5 border px-4 py-3 text-[13px]"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
      {rows.length > 0 ? (
        <SettingsPanel>
          {rows.map((session) => {
            const busy = busyId === session.id;
            const lastActive = `Last active ${formatDate(session.lastSeenAt)}`;
            return (
              <SettingsRow
                key={session.id}
                label={
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="break-words">{session.label}</span>
                    {session.current ? (
                      <span className="rounded-r5-pill bg-r5-accent-soft text-r5-accent-ink inline-flex h-5 items-center px-2 text-[12px] leading-none font-medium">
                        This browser
                      </span>
                    ) : null}
                  </span>
                }
                description={`${lastActive} · signed in ${formatDate(session.createdAt)}`}
              >
                {session.current ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 w-full sm:min-h-8 sm:w-auto"
                    disabled={busyId !== null}
                    aria-busy={busy || undefined}
                    aria-label={`Sign out ${session.label}, ${lastActive.toLowerCase()}`}
                    onClick={() => void endSession(session)}
                  >
                    {busy ? (
                      <Loader2 className="animate-spin" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <LogOut strokeWidth={1.75} aria-hidden="true" />
                    )}
                    {busy ? "Signing out…" : "Sign out"}
                  </Button>
                )}
              </SettingsRow>
            );
          })}
        </SettingsPanel>
      ) : null}
      <p
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className="text-r5-fg-muted mt-2.5 min-h-6 text-[13px] outline-none"
      >
        {notice ? `${notice} ` : ""}
        {onlyThisBrowser ? "No other browsers are signed in to your account." : ""}
      </p>
    </div>
  );
}
