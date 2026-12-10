"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";

const EVENT_TYPES = [
  "progress.updated",
  "highlight.created",
  "highlight.updated",
  "highlight.deleted",
  "bookmark.created",
  "bookmark.updated",
  "bookmark.deleted",
  "note.created",
  "note.updated",
  "note.deleted",
  "offline_log.created",
  "session.started",
  "session.ended",
] as const;

type WebhookEndpoint = {
  id: string;
  url: string;
  subscribedTypes: Array<string>;
  enabled: boolean;
  createdAt: string;
  secret?: string;
};

const hooksQueryKey = ["webhooks"] as const;

/** Webhooks only in V1 — personal API keys deferred (D098). */
export function IntegrationsPanel() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: hooksQueryKey,
    queryFn: async () => (await api<{ endpoints: Array<WebhookEndpoint> }>("/webhooks")).endpoints,
  });
  const [url, setUrl] = useState("");
  const [types, setTypes] = useState<Array<string>>(["progress.updated"]);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formStatus, setFormStatus] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api<{ endpoint: WebhookEndpoint }>("/webhooks", {
        method: "POST",
        body: { url, subscribedTypes: types },
      }),
    onSuccess: ({ endpoint }) => {
      setRevealedSecret(endpoint.secret ?? null);
      setUrl("");
      setFormStatus("Webhook saved. Copy the signing secret now.");
      void queryClient.invalidateQueries({ queryKey: hooksQueryKey });
    },
    onError: (err) => {
      setFormStatus(err instanceof Error ? err.message : "Couldn't create the webhook.");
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

  return (
    <div>
      <div className="bg-secondary/40 text-muted-foreground space-y-1.5 border-b px-5 py-4 text-[13.5px] sm:px-6">
        <p>
          <span className="text-foreground font-medium">Endpoint URL:</span> the HTTPS address on
          your server that receives JSON POST requests.
        </p>
        <p>
          <span className="text-foreground font-medium">Events:</span> choose which reading
          activity should notify your endpoint.
        </p>
        <p>
          <span className="text-foreground font-medium">Signing secret:</span> used to verify that a
          delivery came from Readshelf. It is shown once after creation and never listed again.
        </p>
      </div>

      {revealedSecret ? (
        <div className="border-brand-accent/40 bg-secondary/40 border-b px-5 py-4 sm:px-6">
          <p className="text-[14px] font-medium">Copy this signing secret now</p>
          <p className="text-muted-foreground mt-0.5 text-[13px]">
            It will not be shown again. Store it with your endpoint.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="bg-card min-w-0 flex-1 truncate rounded-md border px-3 py-2 text-[12.5px]">
              {revealedSecret}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 px-3"
              onClick={() => {
                void navigator.clipboard.writeText(revealedSecret);
                toast.success("Copied");
              }}
            >
              <Copy className="size-4" />
              Copy
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 px-3"
              onClick={() => setRevealedSecret(null)}
            >
              Hide
            </Button>
          </div>
        </div>
      ) : null}

      <form
        className="grid gap-4 border-b px-5 py-5 sm:px-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (!url.trim() || types.length === 0 || create.isPending) {
            return;
          }
          setFormStatus(null);
          create.mutate();
        }}
      >
        <p className="text-[14.5px] font-medium">Add a webhook endpoint</p>
        <div className="grid max-w-lg gap-1.5">
          <Label htmlFor="hook-url">Endpoint URL</Label>
          <Input
            id="hook-url"
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com/hooks/readshelf"
            autoComplete="off"
            spellCheck={false}
            required
            className="h-11 font-mono text-[13px]"
          />
        </div>

        <fieldset className="grid max-w-lg gap-2">
          <legend className="mb-1 text-[13.5px] font-medium">Events to send</legend>
          <div className="grid max-h-44 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
            {EVENT_TYPES.map((type) => (
              <label key={type} className="flex min-h-9 items-center gap-2 text-[13px]">
                <Checkbox
                  checked={types.includes(type)}
                  onCheckedChange={() => toggleType(type)}
                  aria-label={type}
                />
                <span className="font-mono text-[12px]">{type}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            role="status"
            aria-live="polite"
            className="text-muted-foreground min-h-5 text-[13px]"
          >
            {create.isPending
              ? "Saving…"
              : formStatus ?? "Deliveries are signed with HMAC-SHA256."}
          </p>
          <Button
            type="submit"
            className="min-h-11 px-4"
            disabled={create.isPending || !url.trim() || types.length === 0}
          >
            {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
            Save webhook
          </Button>
        </div>
      </form>

      {actionError ? (
        <p
          role="alert"
          className="text-destructive border-destructive/30 bg-destructive/5 mx-5 mt-4 rounded-md border px-4 py-3 text-[13.5px] sm:mx-6"
        >
          {actionError}
        </p>
      ) : null}

      {list.isPending ? (
        <div className="px-5 py-4 sm:px-6">
          <Skeleton className="h-16 w-full" />
        </div>
      ) : null}
      {list.isError ? (
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p role="alert" className="text-destructive text-[13.5px]">
            {list.error instanceof Error ? list.error.message : "Couldn't load webhooks."}
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 px-4"
            onClick={() => void list.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}
      {list.data && list.data.length === 0 ? (
        <p className="text-muted-foreground px-5 py-4 text-[13.5px] sm:px-6">
          No webhook endpoints configured yet.
        </p>
      ) : null}
      {list.data && list.data.length > 0 ? (
        <ul>
          {list.data.map((endpoint) => (
            <li
              key={endpoint.id}
              className="flex flex-col gap-3 border-b px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:px-6"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[13.5px]">
                  <span
                    aria-hidden="true"
                    className={
                      endpoint.enabled ? "bg-brand-accent size-2 rounded-full" : "bg-muted-foreground size-2 rounded-full"
                    }
                  />
                  <span className="font-mono break-all">{endpoint.url}</span>
                </p>
                <p className="text-muted-foreground mt-1 text-[12.5px]">
                  {endpoint.enabled ? "Enabled" : "Disabled"} · {endpoint.subscribedTypes.length}{" "}
                  event{endpoint.subscribedTypes.length === 1 ? "" : "s"} · added{" "}
                  {formatDate(endpoint.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 px-3"
                  disabled={busyId === endpoint.id || !endpoint.enabled}
                  onClick={() => void sendTest(endpoint.id)}
                >
                  {busyId === endpoint.id ? <Loader2 className="animate-spin" /> : null}
                  Send test
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive hover:text-destructive min-h-11 px-3"
                  disabled={busyId === endpoint.id}
                  onClick={() => void remove(endpoint.id)}
                >
                  <Trash2 className="size-4" />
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
