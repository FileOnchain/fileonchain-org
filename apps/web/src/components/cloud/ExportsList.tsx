"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";

interface Job {
  id: string;
  status: string;
  /** Ready and unexpired when the page was rendered. */
  downloadable: boolean;
  envelopeCount: number;
  byteSize: number;
  expiresAt: string | null;
  error: string | null;
  createdAt: string;
}

/** A HEAD response has no body, so its status picks the message. */
const downloadError = (status: number): string => {
  switch (status) {
    case 401:
      return "Your session has ended. Sign in again to download.";
    case 403:
      return "Only owners and admins can download exports.";
    case 404:
      return "This export no longer exists.";
    case 410:
      return "This export has expired. Start a new one.";
    default:
      return `Download failed (${status})`;
  }
};

/**
 * Job list of the server-rendered `/cloud/exports` page. Download and
 * delete go through the session-authed `/api/organizations/[id]/exports`
 * routes, which accept owners and admins only, so plain members get the
 * list without controls.
 */
export const ExportsList = ({
  orgId,
  jobs,
  canManage,
}: {
  orgId: string;
  jobs: Job[];
  canManage: boolean;
}) => {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Run one request for a job; `failure` words a refusal. */
  const send = async (
    job: Job,
    method: "HEAD" | "DELETE",
    path: string,
    failure: (res: Response) => string | Promise<string>,
  ): Promise<boolean> => {
    setBusy(job.id);
    setError(null);
    try {
      const res = await fetch(path, { method });
      if (res.ok) return true;
      setError(await failure(res));
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(null);
    }
    return false;
  };

  const download = async (job: Job) => {
    const path = `/api/organizations/${orgId}/exports/${job.id}/download`;
    if (!(await send(job, "HEAD", path, (res) => downloadError(res.status))))
      return;
    trackEvent("cloud_action", { area: "export", action: "download" });
    // The response is an attachment: the browser streams it to disk and
    // stays on this page.
    window.location.assign(path);
  };

  const remove = async (job: Job) => {
    if (!confirm("Delete this export?")) return;
    const path = `/api/organizations/${orgId}/exports/${job.id}`;
    const deleted = await send(job, "DELETE", path, async (res) => {
      const body = await res.json().catch(() => null);
      return body?.error ?? `Delete failed (${res.status})`;
    });
    if (!deleted) return;
    trackEvent("cloud_action", { area: "export", action: "delete" });
    router.refresh();
  };

  return (
    <div className="mt-4 space-y-3">
      {!canManage && (
        <p className="text-xs text-muted">
          Only owners and admins can download or delete exports.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <ul className="divide-y divide-border rounded-md border border-border">
        {jobs.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div>
              <p className="font-mono text-xs">{j.id.slice(0, 12)}…</p>
              <p className="text-xs text-muted">
                status {j.status} · {j.envelopeCount} envelope
                {j.envelopeCount === 1 ? "" : "s"}
                {j.byteSize > 0 && ` · ${j.byteSize} bytes`}
                {j.expiresAt && ` · expires ${j.expiresAt}`}
                {j.error && ` · ${j.error.slice(0, 60)}`}
              </p>
            </div>
            {canManage && (
              <div className="flex gap-2">
                {j.downloadable && (
                  <button
                    type="button"
                    className="rounded border border-border px-2 py-1 text-xs disabled:opacity-50"
                    disabled={busy === j.id}
                    onClick={() => void download(j)}
                  >
                    Download
                  </button>
                )}
                <button
                  type="button"
                  className="rounded border border-border px-2 py-1 text-xs disabled:opacity-50"
                  disabled={busy === j.id}
                  onClick={() => void remove(j)}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
