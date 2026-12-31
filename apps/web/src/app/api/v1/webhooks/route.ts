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
  createWebhook,
  listWebhooks,
  type WebhookInput,
} from "@/lib/server/webhook-endpoints";

/**
 * `GET  /api/v1/webhooks`              list active endpoints for the org
 * `POST /api/v1/webhooks`              create an endpoint
 *
 * Auth: org-scoped API key (`scope = "org"`). The Cloud never lets a
 * personal key talk to webhook config.
 *
 * An endpoint receives events from the whole org, so project keys are
 * refused by every webhook route. Every change to an endpoint (create
 * here; edit, delete, and rotate in the sibling routes) also needs a key
 * whose owner is an org owner or admin. Any org key may read endpoints and
 * redeliver to an existing one.
 */

export async function GET(request: Request) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey || !apiKey.orgId || apiKey.scope === "personal") {
      return NextResponse.json({ error: "Invalid or revoked API key" }, { status: 401 });
    }
    if (apiKey.scope === "project") throw orgWideKeyRequired();
    const endpoints = await listWebhooks(apiKey.orgId);
    return NextResponse.json({ endpoints });
  } catch (error) {
    return asRouteError(error);
  }
}

export async function POST(request: Request) {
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
    const body = (await request.json().catch(() => null)) as WebhookInput;
    return NextResponse.json(
      await createWebhook({ orgId: apiKey.orgId, userId: apiKey.userId }, body),
    );
  } catch (error) {
    return asRouteError(error);
  }
}
