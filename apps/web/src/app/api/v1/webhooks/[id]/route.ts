import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/server/api-keys";
import { asRouteError } from "@/lib/auth";
import { orgWideKeyRequired } from "@/lib/server/http-error";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_WEBHOOKS_DISABLED_BODY,
  isCloudWebhooksEnabled,
} from "@/lib/server/cloud-feature";
import {
  disableWebhook,
  getWebhook,
  updateWebhook,
  type WebhookInput,
} from "@/lib/server/webhook-endpoints";

/**
 * `GET    /api/v1/webhooks/[id]`     read one endpoint + its event list
 * `PATCH  /api/v1/webhooks/[id]`     update url / description / events
 * `DELETE /api/v1/webhooks/[id]`     disable the endpoint (soft delete)
 *
 * PATCH and DELETE need an org owner's or admin's org key (see
 * `../route.ts`).
 */

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey || !apiKey.orgId || apiKey.scope === "personal") {
      return NextResponse.json({ error: "Invalid or revoked API key" }, { status: 401 });
    }
    if (apiKey.scope === "project") throw orgWideKeyRequired();
    const { id } = await params;
    return NextResponse.json({ endpoint: await getWebhook(apiKey.orgId, id) });
  } catch (error) {
    return asRouteError(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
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
    const body = (await request.json().catch(() => null)) as WebhookInput;
    return NextResponse.json({
      endpoint: await updateWebhook(
        { orgId: apiKey.orgId, userId: apiKey.userId },
        id,
        body,
      ),
    });
  } catch (error) {
    return asRouteError(error);
  }
}

export async function DELETE(request: Request, { params }: Params) {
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
    await disableWebhook({ orgId: apiKey.orgId, userId: apiKey.userId }, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return asRouteError(error);
  }
}
