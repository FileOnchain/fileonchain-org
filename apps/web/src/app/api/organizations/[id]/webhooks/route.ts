import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_WEBHOOKS_DISABLED_BODY,
  isCloudWebhooksEnabled,
} from "@/lib/server/cloud-feature";
import { createWebhook, type WebhookInput } from "@/lib/server/webhook-endpoints";
import { asOrgError } from "../../shared";

type Params = { params: Promise<{ id: string }> };

/**
 * `POST /api/organizations/[id]/webhooks`: create an endpoint from the
 * `/cloud/webhooks` page. This route and its siblings (disable, rotate)
 * authenticate by session and need an org owner or admin; `/api/v1/webhooks`
 * is the same surface for API keys. The page reads endpoints on the server,
 * so there is no GET here.
 */
export async function POST(request: Request, { params }: Params) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const userId = await requireUser();
    const { id: orgId } = await params;
    await requireOrgRole(userId, orgId);
    const body = (await request.json().catch(() => null)) as WebhookInput;
    return NextResponse.json(await createWebhook({ orgId, userId }, body));
  } catch (error) {
    return asOrgError(error);
  }
}
