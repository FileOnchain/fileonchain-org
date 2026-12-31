import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_WEBHOOKS_DISABLED_BODY,
  isCloudWebhooksEnabled,
} from "@/lib/server/cloud-feature";
import { disableWebhook } from "@/lib/server/webhook-endpoints";
import { asOrgError } from "../../../shared";

type Params = { params: Promise<{ id: string; webhookId: string }> };

/** `DELETE /api/organizations/[id]/webhooks/[webhookId]`: disable an
 *  endpoint (soft delete). Org owner or admin, by session. */
export async function DELETE(_request: Request, { params }: Params) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const userId = await requireUser();
    const { id: orgId, webhookId } = await params;
    await requireOrgRole(userId, orgId);
    await disableWebhook({ orgId, userId }, webhookId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return asOrgError(error);
  }
}
