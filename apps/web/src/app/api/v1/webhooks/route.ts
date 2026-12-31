import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, webhookEndpoints, webhookSubscriptions, type WebhookEventType } from "@/lib/db";
import { authenticateApiKey } from "@/lib/server/api-keys";
import { asRouteError } from "@/lib/auth";
import { HttpError, orgWideKeyRequired } from "@/lib/server/http-error";
import { requireOrgRole } from "@/lib/server/organizations";
import {
  CLOUD_WEBHOOKS_DISABLED_BODY,
  isCloudWebhooksEnabled,
} from "@/lib/server/cloud-feature";
import { requireWebhookUrl } from "@/lib/server/webhook-request";
import { mintWebhookSecret } from "@/lib/server/webhooks";
import { logActivity } from "@/lib/server/activity";

/**
 * `GET  /api/v1/webhooks`              list active endpoints for the org
 * `POST /api/v1/webhooks`              create an endpoint
 *
 * Auth: org-scoped API key (`scope = "org"`). The Cloud never lets a
 * personal key talk to webhook config.
 *
 * An endpoint receives events from the whole org, so every change to one
 * (create here; edit, delete, and rotate in the sibling routes) needs a
 * key whose owner is an org owner or admin, and refuses project keys.
 * Any org key may read endpoints and redeliver to an existing one.
 */

const VALID_EVENT_TYPES: ReadonlySet<WebhookEventType> = new Set([
  "evidence.sealed",
  "evidence.verified",
  "evidence.expired",
  "agent_run.sealed",
  "anchor.job.settled",
  "signer.rotated",
  "signer.revoked",
  "compliance_report.generated",
]);

const isEventType = (s: unknown): s is WebhookEventType =>
  typeof s === "string" && VALID_EVENT_TYPES.has(s as WebhookEventType);

const listOrg = async (orgId: string) => {
  const rows = await db
    .select()
    .from(webhookEndpoints)
    .where(
      and(eq(webhookEndpoints.orgId, orgId), isNull(webhookEndpoints.disabledAt)),
    )
    .orderBy(desc(webhookEndpoints.createdAt));
  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    description: row.description,
    secretPreview: row.secretPreview,
    createdAt: row.createdAt.toISOString(),
    disabledAt: null as string | null,
  }));
};

export async function GET(request: Request) {
  if (!isCloudWebhooksEnabled()) {
    return NextResponse.json(CLOUD_WEBHOOKS_DISABLED_BODY, { status: 503 });
  }
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey || !apiKey.orgId || apiKey.scope === "personal") {
      return NextResponse.json({ error: "Invalid or revoked API key" }, { status: 401 });
    }
    const endpoints = await listOrg(apiKey.orgId);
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
    const body = (await request.json().catch(() => null)) as {
      url?: unknown;
      description?: unknown;
      events?: unknown;
    } | null;
    const url = requireWebhookUrl(body?.url);
    const events: WebhookEventType[] = Array.isArray(body?.events)
      ? body.events.filter(isEventType)
      : [];
    if (events.length === 0) {
      throw new HttpError(
        400,
        "events must be a non-empty array of WebhookEventType values",
        "bad_request",
      );
    }
    const description =
      typeof body?.description === "string" ? body.description.slice(0, 200) : "";

    const minted = mintWebhookSecret();
    const [endpoint] = await db
      .insert(webhookEndpoints)
      .values({
        orgId: apiKey.orgId,
        url,
        description,
        encryptedSecret: minted.sealed,
        secretPreview: minted.preview,
        createdByUserId: apiKey.userId,
      })
      .returning();
    if (!endpoint) throw new HttpError(500, "Insert returned no row", "internal_error");

    if (events.length > 0) {
      await db
        .insert(webhookSubscriptions)
        .values(
          events.map((eventType) => ({
            endpointId: endpoint.id,
            eventType,
          })),
        );
    }
    await logActivity(apiKey.userId, "webhook_created", {
      endpointId: endpoint.id,
      url: endpoint.url,
      events: events.join(","),
    });

    return NextResponse.json({
      endpoint: {
        id: endpoint.id,
        url: endpoint.url,
        description: endpoint.description,
        events,
        secretPreview: endpoint.secretPreview,
        createdAt: endpoint.createdAt.toISOString(),
      },
      // Plaintext is shown exactly once at creation. Subsequent GETs
      // redact it; rotate_secret re-shows it.
      secret: minted.plaintext,
    });
  } catch (error) {
    return asRouteError(error);
  }
}

/** Re-exported for `/api/v1/webhooks/[id]/route.ts` — session-authed
 *  management uses the same `requireUser` path that the v1 API key
 *  surface uses, so the ownership check lives here.
 *  (Note: do not export `requireUser` from this file — Next.js rejects
 *  non-handler exports in route files. The sibling route imports it
 *  from `@/lib/auth` directly.) */
