import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_EXPORTS_DISABLED_BODY,
  isCloudExportsEnabled,
} from "@/lib/server/cloud-feature";
import {
  archiveHeaders,
  getDownloadableExport,
  streamArchive,
} from "@/lib/server/exports";
import { asOrgError } from "../../../../shared";

type Params = { params: Promise<{ id: string; exportId: string }> };

/** Seconds a large archive may take to stream. */
export const maxDuration = 300;

/**
 * `GET /api/organizations/[id]/exports/[exportId]/download`: stream the TAR
 * to the `/cloud/exports` page. Org owner or admin, by session. An export
 * can hold every project's envelopes, so plain members are refused.
 */
export async function GET(_request: Request, { params }: Params) {
  if (!isCloudExportsEnabled()) {
    return NextResponse.json(CLOUD_EXPORTS_DISABLED_BODY, { status: 503 });
  }
  try {
    const userId = await requireUser();
    const { id: orgId, exportId } = await params;
    await requireOrgRole(userId, orgId);
    const job = await getDownloadableExport(orgId, exportId);
    return await streamArchive(job, userId);
  } catch (error) {
    return asOrgError(error);
  }
}

/** Same checks without the archive. The page asks this first, so a refusal
 *  shows up there and the browser never leaves it for a JSON error. */
export async function HEAD(_request: Request, { params }: Params) {
  if (!isCloudExportsEnabled()) return new Response(null, { status: 503 });
  try {
    const userId = await requireUser();
    const { id: orgId, exportId } = await params;
    await requireOrgRole(userId, orgId);
    const job = await getDownloadableExport(orgId, exportId);
    return new Response(null, { headers: archiveHeaders(job) });
  } catch (error) {
    return new Response(null, { status: asOrgError(error).status });
  }
}
