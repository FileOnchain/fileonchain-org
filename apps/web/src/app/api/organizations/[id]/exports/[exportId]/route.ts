import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_EXPORTS_DISABLED_BODY,
  isCloudExportsEnabled,
} from "@/lib/server/cloud-feature";
import { deleteExportJob } from "@/lib/server/exports";
import { asOrgError } from "../../../shared";

type Params = { params: Promise<{ id: string; exportId: string }> };

/**
 * `DELETE /api/organizations/[id]/exports/[exportId]`: delete a job and its
 * archive from the `/cloud/exports` page. Org owner or admin, by session;
 * `/api/v1/exports/[id]` is the same call for API keys.
 */
export async function DELETE(_request: Request, { params }: Params) {
  if (!isCloudExportsEnabled()) {
    return NextResponse.json(CLOUD_EXPORTS_DISABLED_BODY, { status: 503 });
  }
  try {
    const userId = await requireUser();
    const { id: orgId, exportId } = await params;
    await requireOrgRole(userId, orgId);
    await deleteExportJob(orgId, exportId, null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return asOrgError(error);
  }
}
