"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { WEBHOOK_EVENT_TYPES } from "@/lib/webhook-events";

interface Endpoint {
  id: string;
  url: string;
  description: string;
  secretPreview: string;
  disabledAt: string | null;
  createdAt: string;
  events: string[];
}

/**
 * Endpoint list of the server-rendered `/cloud/webhooks` page, with the
 * controls to create, rotate, and disable. Writes go through the
 * session-authed `/api/organizations/[id]/webhooks` routes, which accept
 * owners and admins only, so plain members get the list without controls.
 */
export const WebhookEditor = ({
  orgId,
  endpoints,
  canManage,
}: {
  orgId: string;
  endpoints: Endpoint[];
  canManage: boolean;
}) => {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [desc, setDesc] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last secret handed out. The server never shows it again, so it
   *  stays on screen until another one replaces it. */
  const [secret, setSecret] = useState<{ url: string; value: string } | null>(
    null,
  );

  /** Send one change. Returns the response body, or null after showing
   *  what went wrong. */
  const send = async (
    method: "POST" | "DELETE",
    path: string,
    body?: unknown,
  ): Promise<{ secret?: string } | null> => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/organizations/${orgId}/webhooks${path}`, {
        method,
        ...(body !== undefined && {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) return data ?? {};
      setError(data?.error ?? `Failed (${res.status})`);
    } catch {
      setError("Could not reach the server. Reload the page before trying again.");
    } finally {
      setBusy(false);
    }
    return null;
  };

  const create = async () => {
    if (!url.trim()) return;
    if (events.length === 0) {
      setError("Pick at least one event");
      return;
    }
    const created = await send("POST", "", { url, description: desc, events });
    if (!created) return;
    trackEvent("cloud_action", { area: "webhook", action: "create" });
    if (created.secret) setSecret({ url, value: created.secret });
    setUrl("");
    setDesc("");
    setEvents([]);
    router.refresh();
  };

  const rotate = async (endpoint: Endpoint) => {
    if (
      !confirm(
        "Rotate the signing secret? Deliveries are signed with the new one right away, so your receiver has to switch too.",
      )
    )
      return;
    const rotated = await send("POST", `/${endpoint.id}/rotate_secret`);
    if (!rotated) return;
    trackEvent("cloud_action", { area: "webhook", action: "rotate_secret" });
    if (rotated.secret) setSecret({ url: endpoint.url, value: rotated.secret });
  };

  const disable = async (endpoint: Endpoint) => {
    if (!confirm("Disable this endpoint? It cannot be enabled again.")) return;
    if (!(await send("DELETE", `/${endpoint.id}`))) return;
    trackEvent("cloud_action", { area: "webhook", action: "disable" });
    router.refresh();
  };

  return (
    <div className="mt-3 space-y-4">
      {canManage ? (
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://your-app.example.com/hook"
            className="rounded border border-border bg-background px-3 py-1.5 text-sm sm:col-span-2"
            required
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Description (optional)"
            className="rounded border border-border bg-background px-3 py-1.5 text-sm sm:col-span-2"
            maxLength={200}
          />
          <div className="sm:col-span-2 flex flex-wrap gap-2">
            {WEBHOOK_EVENT_TYPES.map((eventType) => {
              const on = events.includes(eventType);
              return (
                <button
                  key={eventType}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setEvents((prev) =>
                      on
                        ? prev.filter((e) => e !== eventType)
                        : [...prev, eventType],
                    )
                  }
                  className={`rounded border px-2 py-1 text-xs ${
                    on
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted"
                  }`}
                >
                  {eventType}
                </button>
              );
            })}
          </div>
          <div className="sm:col-span-2 flex items-center gap-3">
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
              disabled={busy}
            >
              Create endpoint
            </button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-muted">
          Only owners and admins can create or change webhooks.
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      {secret && (
        <p role="status" className="break-all text-xs">
          Signing secret for <code className="font-mono">{secret.url}</code>{" "}
          (shown once): <code className="font-mono">{secret.value}</code>
        </p>
      )}

      <ul className="divide-y divide-border rounded-md border border-border">
        {endpoints.length === 0 && (
          <li className="px-4 py-3 text-sm text-muted">No endpoints yet.</li>
        )}
        {endpoints.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div>
              <p className="font-mono text-xs">{e.url}</p>
              <p className="text-xs text-muted">
                {e.description || "(no description)"}
                {" · "}events: {e.events.join(", ") || "—"}
                {e.disabledAt && (
                  <span className="ml-2 rounded bg-danger/10 px-2 py-0.5 text-danger">
                    disabled
                  </span>
                )}
              </p>
            </div>
            {canManage && !e.disabledAt && (
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded border border-border px-2 py-1 text-xs disabled:opacity-50"
                  disabled={busy}
                  onClick={() => void rotate(e)}
                >
                  Rotate secret
                </button>
                <button
                  type="button"
                  className="rounded border border-border px-2 py-1 text-xs disabled:opacity-50"
                  disabled={busy}
                  onClick={() => void disable(e)}
                >
                  Disable
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
