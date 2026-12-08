"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

  const create = useMutation({
    mutationFn: () =>
      api<{ endpoint: WebhookEndpoint }>("/webhooks", {
        method: "POST",
        body: { url, subscribedTypes: types },
      }),
    onSuccess: ({ endpoint }) => {
      setRevealedSecret(endpoint.secret ?? null);
      setUrl("");
      void queryClient.invalidateQueries({ queryKey: hooksQueryKey });
      toast.success("Webhook created. Copy the secret now.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't create webhook."),
  });

  async function remove(id: string) {
    if (busyId) {return;}
    setBusyId(id);
    try {
      await api(`/webhooks/${id}`, { method: "DELETE" });
      toast.success("Webhook removed.");
      void queryClient.invalidateQueries({ queryKey: hooksQueryKey });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove webhook.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendTest(id: string) {
    if (busyId) {return;}
    setBusyId(id);
    try {
      const { delivery } = await api<{
        delivery: { ok: boolean; statusCode: number | null; error: string | null };
      }>(`/webhooks/${id}/test`, { method: "POST", body: {} });
      if (delivery.ok) {toast.success(`Test delivered (HTTP ${delivery.statusCode}).`);}
      else {toast.error(delivery.error ?? "Test delivery failed.");}
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't send test.");
    } finally {
      setBusyId(null);
    }
  }

  function toggleType(t: string) {
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  }

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">
        HTTPS endpoints only. We sign each delivery with HMAC-SHA256 and a bearer secret. Deliveries can wait
        while the server sleeps.
      </p>

      {revealedSecret ? (
        <div className="mb-4 rounded-md border border-primary/30 bg-muted/40 p-3">
          <p className="text-sm font-medium">Copy this signing secret now</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-1.5 text-xs">
              {revealedSecret}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(revealedSecret);
                toast.success("Copied");
              }}
            >
              <Copy className="size-4" />
              Copy
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => setRevealedSecret(null)}
          >
            Hide
          </Button>
        </div>
      ) : null}

      <form
        className="mb-6 grid max-w-lg gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!url.trim() || types.length === 0 || create.isPending) {return;}
          create.mutate();
        }}
      >
        <Field
          id="hookUrl"
          label="Endpoint URL"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/hooks/readshelf"
          required
        />
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Events</legend>
          <div className="grid max-h-40 gap-1.5 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
            {EVENT_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm">
                <Checkbox checked={types.includes(t)} onCheckedChange={() => toggleType(t)} />
                <span className="font-mono text-xs">{t}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" disabled={create.isPending || !url.trim() || types.length === 0}>
          {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
          Add webhook
        </Button>
      </form>

      {list.isPending ? <Skeleton className="h-16 w-full" /> : null}
      {list.isError ? (
        <p className="text-sm text-destructive">
          {list.error instanceof Error ? list.error.message : "Couldn't load webhooks."}
        </p>
      ) : null}
      {list.data && list.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">No webhooks yet.</p>
      ) : null}
      {list.data && list.data.length > 0 ? (
        <ul className="divide-y rounded-md border">
          {list.data.map((ep) => (
            <li key={ep.id} className="grid gap-2 px-3 py-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{ep.url}</p>
                  <p className="text-xs text-muted-foreground">
                    {ep.enabled ? "Enabled" : "Disabled"} · {ep.subscribedTypes.length} event
                    {ep.subscribedTypes.length === 1 ? "" : "s"} · {formatDate(ep.createdAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === ep.id || !ep.enabled}
                    onClick={() => void sendTest(ep.id)}
                  >
                    {busyId === ep.id ? <Loader2 className="animate-spin" /> : null}
                    Send test
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === ep.id}
                    onClick={() => void remove(ep.id)}
                  >
                    <Trash2 className="size-4" />
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
