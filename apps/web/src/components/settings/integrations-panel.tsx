"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Copy, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";
import { copyText } from "@/lib/copy-text";
import { formatDate } from "@/lib/format";

const EVENT_TYPES = [
  "progress.updated",
  "offline_log.created",
  "highlight.created",
  "highlight.updated",
  "highlight.deleted",
  "bookmark.created",
  "bookmark.updated",
  "bookmark.deleted",
  "note.created",
  "note.updated",
  "note.deleted",
  "session.started",
  "session.ended",
] as const;

const DEFAULT_EVENTS = ["progress.updated", "offline_log.created", "highlight.created", "note.created"];

type WebhookEndpoint = {
  id: string;
  url: string;
  subscribedTypes: Array<string>;
  enabled: boolean;
  /** Why the server switched it off by itself */
  disabledReason?: string | null;
  createdAt: string;
  secret?: string;
};

const hooksQueryKey = ["webhooks"] as const;

type WebhookList = { enabled?: boolean; endpoints: Array<WebhookEndpoint> };

/** Webhooks only in V1 — personal API keys deferred (D098). */
export function IntegrationsPanel() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: hooksQueryKey,
    queryFn: () => api<WebhookList>("/webhooks"),
  });
  const [url, setUrl] = useState("");
  const [types, setTypes] = useState<Array<string>>(DEFAULT_EVENTS);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formStatus, setFormStatus] = useState<{ kind: "info" | "error"; message: string } | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api<{ endpoint: WebhookEndpoint }>("/webhooks", {
        method: "POST",
        body: { url, subscribedTypes: types },
      }),
    onSuccess: ({ endpoint }) => {
      setRevealedSecret(endpoint.secret ?? null);
      setUrl("");
      setTypes(DEFAULT_EVENTS);
      setFormStatus(null);
      void queryClient.invalidateQueries({ queryKey: hooksQueryKey });
    },
    onError: (err) => {
      setFormStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Couldn't create the webhook.",
      });
    },
  });

  async function remove(id: string) {
    if (busyId) {
      return;
    }
    setBusyId(id);
    setActionError(null);
    try {
      await api(`/webhooks/${id}`, { method: "DELETE" });
      void queryClient.invalidateQueries({ queryKey: hooksQueryKey });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Couldn't remove the webhook.");
    } finally {
      setBusyId(null);
    }
  }

  async function turnOn(id: string) {
    if (busyId) {
      return;
    }
    setBusyId(id);
    setActionError(null);
    try {
      await api(`/webhooks/${id}`, { method: "PATCH", body: { enabled: true } });
      await queryClient.invalidateQueries({ queryKey: hooksQueryKey });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Couldn't turn the webhook on.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendTest(id: string) {
    if (busyId) {
      return;
    }
    setBusyId(id);
    setActionError(null);
    try {
      const { delivery } = await api<{
        delivery: { ok: boolean; statusCode: number | null; error: string | null };
      }>(`/webhooks/${id}/test`, { method: "POST", body: {} });
      if (delivery.ok) {
        toast.success(`Test delivered (HTTP ${delivery.statusCode}).`);
      } else {
        setActionError(delivery.error ?? "The test delivery failed.");
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Couldn't send the test.");
    } finally {
      setBusyId(null);
    }
  }

  function toggleType(type: string) {
    setTypes((prev) => (prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]));
  }

  function resetForm() {
    setUrl("");
    setTypes(DEFAULT_EVENTS);
    setFormStatus(null);
  }

  if (list.isPending) {
    return (
      <div className="px-4 py-4 sm:px-5" aria-busy="true" aria-label="Loading webhooks">
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  const switchedOff = [list.error, create.error].some(
    (error) => error instanceof ApiError && error.code === "WEBHOOKS_OFF",
  );
  if (switchedOff || list.data?.enabled === false) {
    return (
      <p className="px-4 py-5 text-[14px] leading-[1.55] text-r5-fg-muted sm:px-5">
        Webhooks aren&apos;t available yet.
      </p>
    );
  }

  if (!list.data) {
    return (
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p role="alert" className="text-[13px] text-r5-danger">
          Couldn&apos;t load webhooks. {list.error?.message}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void list.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  const { endpoints } = list.data;

  return (
    <div>
      {revealedSecret ? (
        <div
          role="status"
          className="border-b border-r5-accent/25 bg-r5-accent-soft px-4 py-5 sm:px-5"
        >
          <p className="text-[16px] font-semibold text-r5-accent-ink">Copy this signing secret now</p>
          <p className="mt-1 text-[13px] text-r5-accent-ink/90">
            It won&apos;t be shown again. Store it with your endpoint.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-r5-md border border-r5-border-strong bg-r5-surface px-3 py-2 font-mono text-[12.5px] text-r5-fg">
              {revealedSecret}
            </code>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="min-h-11 sm:min-h-9"
              onClick={() => {
                void copyText(revealedSecret).then((copied) =>
                  copied
                    ? toast.success("Copied")
                    : toast.error("Couldn't copy. Select the secret and copy it."),
                );
              }}
            >
              <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Copy
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              className="min-h-11 sm:min-h-9"
              onClick={() => setRevealedSecret(null)}
            >
              Done
            </Button>
          </div>
        </div>
      ) : null}

      <form
        className="grid gap-4 border-b border-r5-border px-4 py-5 sm:px-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!url.trim() || types.length === 0 || create.isPending) {
            return;
          }
          setFormStatus(null);
          create.mutate();
        }}
      >
        <div>
          <h3 className="text-[14px] font-semibold text-r5-fg">Add a webhook endpoint</h3>
          <p className="mt-0.5 text-[13px] text-r5-fg-muted">
            The HTTPS address on your server that receives JSON POST requests.
          </p>
        </div>

        <div className="grid max-w-lg gap-1.5">
          <Label htmlFor="hook-url" className="text-[13px] font-medium text-r5-fg">
            Endpoint URL
          </Label>
          <Input
            id="hook-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/hooks/readshelf"
            autoComplete="off"
            spellCheck={false}
            required
            className="h-11 font-mono text-[13px] sm:h-9"
          />
        </div>

        <fieldset className="grid max-w-lg gap-2">
          <legend className="mb-1 text-[13px] font-medium text-r5-fg">Events to send</legend>
          <div className="grid gap-1 rounded-r5-md border border-r5-border bg-r5-surface p-2 sm:grid-cols-2">
            {EVENT_TYPES.map((type) => (
              <label
                key={type}
                className="flex min-h-11 cursor-pointer sm:min-h-9 items-center gap-2.5 rounded-r5-sm px-1.5 text-[13px] hover:bg-r5-muted/60"
              >
                <Checkbox
                  checked={types.includes(type)}
                  onCheckedChange={() => toggleType(type)}
                  aria-label={type}
                />
                <span className="font-mono text-[12px] text-r5-fg">{type}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {formStatus?.kind === "error" ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-3.5 py-2.5 text-[13px] text-r5-danger"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{formStatus.message}</span>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] leading-[1.45] text-r5-fg-muted">
            {create.isPending
              ? "Saving…"
              : "Deliveries are signed with HMAC-SHA256. The signing secret is shown once after you save."}
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="min-h-11 sm:min-h-9"
              disabled={
                create.isPending ||
                (!url &&
                  types.length === DEFAULT_EVENTS.length &&
                  DEFAULT_EVENTS.every((item) => types.includes(item)))
              }
              onClick={resetForm}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="min-h-11 sm:min-h-9"
              disabled={create.isPending || !url.trim() || types.length === 0}
            >
              {create.isPending ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : null}
              Save webhook
            </Button>
          </div>
        </div>
      </form>

      {actionError ? (
        <div
          role="alert"
          className="mx-4 mt-4 flex items-start gap-2.5 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 text-[13px] text-r5-danger sm:mx-5"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      ) : null}

      {endpoints.length === 0 ? (
        <p className="px-4 py-4 text-[13px] text-r5-fg-muted sm:px-5">
          No webhook endpoints configured yet.
        </p>
      ) : null}
      {endpoints.length > 0 ? (
        <ul className="divide-y divide-r5-border">
          {endpoints.map((endpoint) => (
            <li
              key={endpoint.id}
              className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[13px]">
                  <span
                    aria-hidden="true"
                    className={
                      endpoint.enabled
                        ? "size-2 shrink-0 rounded-full bg-r5-success"
                        : "size-2 shrink-0 rounded-full bg-r5-fg-subtle"
                    }
                  />
                  <span className="font-mono break-all text-r5-fg">{endpoint.url}</span>
                </p>
                <p className="mt-1 pl-4 text-[12px] text-r5-fg-muted tabular-nums">
                  {endpoint.enabled ? "Enabled" : "Disabled"} · {endpoint.subscribedTypes.length}{" "}
                  event{endpoint.subscribedTypes.length === 1 ? "" : "s"} · added{" "}
                  {formatDate(endpoint.createdAt)}
                </p>
                {!endpoint.enabled && endpoint.disabledReason ? (
                  <p className="mt-1 pl-4 text-[13px] text-r5-danger">
                    {endpoint.disabledReason} Check your endpoint, then turn it on again.
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {endpoint.enabled ? null : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 sm:min-h-8"
                    disabled={busyId !== null}
                    onClick={() => void turnOn(endpoint.id)}
                  >
                    Turn on
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  disabled={busyId === endpoint.id || !endpoint.enabled}
                  onClick={() => void sendTest(endpoint.id)}
                >
                  {busyId === endpoint.id ? (
                    <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  ) : null}
                  Send test
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-r5-danger hover:bg-r5-danger-soft hover:text-r5-danger sm:min-h-8"
                  disabled={busyId === endpoint.id}
                  onClick={() => void remove(endpoint.id)}
                >
                  <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
