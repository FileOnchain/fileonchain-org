import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/server/api-keys";
import { asRouteError } from "@/lib/auth";
import {
  CLOUD_EXPORTS_DISABLED_BODY,
  isCloudExportsEnabled,
} from "@/lib/server/cloud-feature";
import { authorizeDownload, streamExportArchive } from "@/lib/server/exports";
import { logActivity } from "@/lib/server/activity";

/**
 * `GET /api/v1/exports/[id]/download?token=…` — streams the TAR
 * archive. Authentication is the org-scoped API key (Bearer) plus the
 * token in the query string, read from `GET /api/v1/exports/[id]` once
 * the job is ready.
 *
 * The archive is built from the database as the client reads it: `pull`
 * asks for the next envelope only when there is room. If the build fails
 * midway the connection breaks, so a cut archive is not a finished one.
 */

/** Seconds a large archive may take to stream. */
export const maxDuration = 300;

const isNonEmptyString = (s: unknown): s is string =>
  typeof s === "string" && s.length > 0;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isCloudExportsEnabled()) {
    return NextResponse.json(CLOUD_EXPORTS_DISABLED_BODY, { status: 503 });
  }
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey || !apiKey.orgId) {
      return NextResponse.json({ error: "Invalid or revoked API key" }, { status: 401 });
    }
    const url = new URL(request.url);
    const token = url.searchParams.get("token") ?? "";
    if (!isNonEmptyString(token)) {
      return NextResponse.json(
        { error: "Missing ?token=…" },
        { status: 400 },
      );
    }
    const { id } = await params;
    const row = await authorizeDownload(
      id,
      token,
      apiKey.orgId,
      apiKey.projectId,
    );
    await logActivity(apiKey.userId, "export_downloaded", {
      exportId: row.id,
    });
    const archive = streamExportArchive(row);
    const webStream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { value, done } = await archive.next();
        if (done) controller.close();
        else controller.enqueue(new Uint8Array(value));
      },
      async cancel() {
        await archive.return();
      },
    });
    return new Response(webStream, {
      status: 200,
      headers: {
        "content-type": "application/x-tar",
        "content-disposition": `attachment; filename="evidence-export-${row.id}.tar"`,
      },
    });
  } catch (error) {
    return asRouteError(error);
  }
}
