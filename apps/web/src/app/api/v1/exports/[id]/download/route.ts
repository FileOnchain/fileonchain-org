import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/server/api-keys";
import { asRouteError } from "@/lib/auth";
import {
  CLOUD_EXPORTS_DISABLED_BODY,
  isCloudExportsEnabled,
} from "@/lib/server/cloud-feature";
import { authorizeDownload, streamArchive } from "@/lib/server/exports";

/**
 * `GET /api/v1/exports/[id]/download?token=…` — streams the TAR
 * archive. Authentication is the org-scoped API key (Bearer) plus the
 * token in the query string, read from `GET /api/v1/exports/[id]` once
 * the job is ready.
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
    return await streamArchive(row, apiKey.userId);
  } catch (error) {
    return asRouteError(error);
  }
}
