import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/server/api-keys";
import { asRouteError } from "@/lib/auth";
import { orgWideKeyRequired } from "@/lib/server/http-error";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_WEBHOOKS_DISABLED_BODY,
  isCloudWebhooksEnabled,
} from "@/lib/server/cloud-feature";
import { rotateWebhookSecret } from "@/lib/server/webhook-endpoints";

/**
 * `POST /api/v1/webhooks/[id]/rotate_secret` — mint a fresh signing
 * secret and return the plaintext once. Needs an org owner's or admin's
 * org key (see `../../route.ts`).
 */

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey || !apiKey.orgId || apiKey.scope === "personal") {
      return NextResponse.json({ error: "Invalid or revoked API key" }, { status: 401 });
    }
    if (apiKey.scope === "project") throw orgWideKeyRequired();
    await requireOrgRole(apiKey.userId, apiKey.orgId);
    const { id } = await params;
    return NextResponse.json(
      await rotateWebhookSecret({ orgId: apiKey.orgId, userId: apiKey.userId }, id),
    );
  } catch (error) {
    return asRouteError(error);
  }
}
