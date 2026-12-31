import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_WEBHOOKS_DISABLED_BODY,
  isCloudWebhooksEnabled,
} from "@/lib/server/cloud-feature";
import { rotateWebhookSecret } from "@/lib/server/webhook-endpoints";
import { asOrgError } from "../../../../shared";

type Params = { params: Promise<{ id: string; webhookId: string }> };

/** `POST /api/organizations/[id]/webhooks/[webhookId]/rotate_secret`: mint
 *  a new signing secret and return it once. Org owner or admin, by session. */
export async function POST(_request: Request, { params }: Params) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const userId = await requireUser();
    const { id: orgId, webhookId } = await params;
    await requireOrgRole(userId, orgId);
    return NextResponse.json(await rotateWebhookSecret({ orgId, userId }, webhookId));
  } catch (error) {
    return asOrgError(error);
  }
}
