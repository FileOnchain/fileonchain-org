import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  db,
  webhookDeliveries,
  webhookEndpoints,
  webhookSubscriptions,
  type WebhookEventType,
} from "@/lib/db";
import { logActivity } from "@/lib/server/activity";
import { HttpError } from "@/lib/server/http-error";
import { requireWebhookUrl } from "@/lib/server/webhook-request";
import { mintWebhookSecret } from "@/lib/server/webhooks";
import { WEBHOOK_EVENT_TYPES } from "@/lib/webhook-events";

/**
 * Reading and changing an org's webhook endpoints. Shared by the API-key
 * routes (`/api/v1/webhooks*`) and the session routes behind the
 * `/cloud/webhooks` page (`/api/organizations/[id]/webhooks*`).
 *
 * Nothing here checks who is asking: an endpoint receives events from the
 * whole org, so each route must call `requireOrgRole` before a change.
 */

/** Who makes a change, and in which org. */
export interface WebhookActor {
  orgId: string;
  userId: string;
}

/** The JSON body of a create or update request, not yet validated. */
export type WebhookInput = {
  url?: unknown;
  description?: unknown;
  events?: unknown;
} | null;

/** The known event types in `input`, each once. */
const knownEvents = (input: unknown[]): WebhookEventType[] =>
  WEBHOOK_EVENT_TYPES.filter((eventType) => input.includes(eventType));

const findEndpoint = async (orgId: string, id: string) => {
  const [endpoint] = await db
    .select()
    .from(webhookEndpoints)
    .where(and(eq(webhookEndpoints.id, id), eq(webhookEndpoints.orgId, orgId)))
    .limit(1);
  if (!endpoint) throw new HttpError(404, "Webhook not found", "not_found");
  return endpoint;
};

/** The org's active endpoints, newest first. */
export const listWebhooks = async (orgId: string) => {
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

/** What the `/cloud/webhooks` page shows: every endpoint of the org, disabled
 *  ones included, and the latest deliveries across all of them. */
export const getWebhookOverview = async (orgId: string) => {
  const ofOrg = eq(webhookEndpoints.orgId, orgId);
  const [rows, subscriptions, deliveries] = await Promise.all([
    db
      .select()
      .from(webhookEndpoints)
      .where(ofOrg)
      .orderBy(desc(webhookEndpoints.createdAt)),
    db
      .select({
        endpointId: webhookSubscriptions.endpointId,
        eventType: webhookSubscriptions.eventType,
      })
      .from(webhookSubscriptions)
      .innerJoin(
        webhookEndpoints,
        eq(webhookEndpoints.id, webhookSubscriptions.endpointId),
      )
      .where(ofOrg),
    db
      .select({
        id: webhookDeliveries.id,
        endpointUrl: webhookEndpoints.url,
        eventType: webhookDeliveries.eventType,
        eventId: webhookDeliveries.eventId,
        attempts: webhookDeliveries.attempts,
        deliveredAt: webhookDeliveries.deliveredAt,
        lastError: webhookDeliveries.lastError,
      })
      .from(webhookDeliveries)
      .innerJoin(
        webhookEndpoints,
        eq(webhookEndpoints.id, webhookDeliveries.endpointId),
      )
      .where(ofOrg)
      .orderBy(desc(webhookDeliveries.createdAt))
      .limit(25),
  ]);
  return {
    endpoints: rows.map((row) => ({
      id: row.id,
      url: row.url,
      description: row.description,
      secretPreview: row.secretPreview,
      disabledAt: row.disabledAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      events: subscriptions
        .filter((s) => s.endpointId === row.id)
        .map((s) => s.eventType),
    })),
    deliveries: deliveries.map((d) => ({
      ...d,
      deliveredAt: d.deliveredAt?.toISOString() ?? null,
    })),
  };
};

/** One endpoint and its event list. */
export const getWebhook = async (orgId: string, id: string) => {
  const endpoint = await findEndpoint(orgId, id);
  const subscriptions = await db
    .select({ eventType: webhookSubscriptions.eventType })
    .from(webhookSubscriptions)
    .where(eq(webhookSubscriptions.endpointId, endpoint.id));
  return {
    id: endpoint.id,
    url: endpoint.url,
    description: endpoint.description,
    events: subscriptions.map((s) => s.eventType),
    secretPreview: endpoint.secretPreview,
    createdAt: endpoint.createdAt.toISOString(),
    disabledAt: endpoint.disabledAt?.toISOString() ?? null,
  };
};

/** Create an endpoint. The plaintext secret is returned here once; reads
 *  redact it and only a rotation gives out a new one. */
export const createWebhook = async (
  { orgId, userId }: WebhookActor,
  input: WebhookInput,
) => {
  const url = requireWebhookUrl(input?.url);
  const events = Array.isArray(input?.events) ? knownEvents(input.events) : [];
  if (events.length === 0) {
    throw new HttpError(
      400,
      "events must be a non-empty array of WebhookEventType values",
      "bad_request",
    );
  }
  const description =
    typeof input?.description === "string" ? input.description.slice(0, 200) : "";

  const minted = mintWebhookSecret();
  const [endpoint] = await db
    .insert(webhookEndpoints)
    .values({
      orgId,
      url,
      description,
      encryptedSecret: minted.sealed,
      secretPreview: minted.preview,
      createdByUserId: userId,
    })
    .returning();
  if (!endpoint) throw new HttpError(500, "Insert returned no row", "internal_error");
  await db
    .insert(webhookSubscriptions)
    .values(events.map((eventType) => ({ endpointId: endpoint.id, eventType })));
  await logActivity(userId, "webhook_created", {
    endpointId: endpoint.id,
    url: endpoint.url,
    events: events.join(","),
  });

  return {
    endpoint: {
      id: endpoint.id,
      url: endpoint.url,
      description: endpoint.description,
      events,
      secretPreview: endpoint.secretPreview,
      createdAt: endpoint.createdAt.toISOString(),
    },
    secret: minted.plaintext,
  };
};

/** Change the fields present in `input`; `events` replaces the whole
 *  subscription list. */
export const updateWebhook = async (
  { orgId, userId }: WebhookActor,
  id: string,
  input: WebhookInput,
) => {
  const endpoint = await findEndpoint(orgId, id);
  const updates: Partial<typeof webhookEndpoints.$inferInsert> = {};
  if (typeof input?.url === "string") {
    updates.url = requireWebhookUrl(input.url);
  }
  if (typeof input?.description === "string") {
    updates.description = input.description.slice(0, 200);
  }
  if (Object.keys(updates).length > 0) {
    await db
      .update(webhookEndpoints)
      .set(updates)
      .where(eq(webhookEndpoints.id, endpoint.id));
  }
  if (Array.isArray(input?.events)) {
    // Replace the subscription set as a unit. Cheaper than diffing
    // and correct for the common case (org changes the event list
    // together when an integration changes).
    const next = knownEvents(input.events);
    await db.transaction(async (tx) => {
      await tx
        .delete(webhookSubscriptions)
        .where(eq(webhookSubscriptions.endpointId, endpoint.id));
      if (next.length > 0) {
        await tx
          .insert(webhookSubscriptions)
          .values(next.map((eventType) => ({ endpointId: endpoint.id, eventType })));
      }
    });
  }
  await logActivity(userId, "webhook_updated", { endpointId: endpoint.id });
  return getWebhook(orgId, id);
};

/** Soft delete (`disabled_at = now()`): the row and its delivery log stay,
 *  new events skip the endpoint, and pending deliveries are not sent. */
export const disableWebhook = async (
  { orgId, userId }: WebhookActor,
  id: string,
): Promise<void> => {
  const endpoint = await findEndpoint(orgId, id);
  const [updated] = await db
    .update(webhookEndpoints)
    .set({ disabledAt: new Date() })
    .where(eq(webhookEndpoints.id, endpoint.id))
    .returning({ id: webhookEndpoints.id });
  if (!updated) throw new HttpError(404, "Webhook not found", "not_found");
  await logActivity(userId, "webhook_revoked", { endpointId: endpoint.id });
};

/** Replace the signing secret and return the new plaintext once. Every
 *  delivery sent from now on is signed with it, retries included, so the
 *  receiver has to switch too: that is the point of rotation. */
export const rotateWebhookSecret = async (
  { orgId, userId }: WebhookActor,
  id: string,
) => {
  const endpoint = await findEndpoint(orgId, id);
  const minted = mintWebhookSecret();
  const [updated] = await db
    .update(webhookEndpoints)
    .set({ encryptedSecret: minted.sealed, secretPreview: minted.preview })
    .where(eq(webhookEndpoints.id, endpoint.id))
    .returning({ id: webhookEndpoints.id });
  if (!updated) throw new HttpError(500, "Rotate returned no row", "internal_error");
  await logActivity(userId, "webhook_secret_rotated", { endpointId: endpoint.id });
  return { secret: minted.plaintext, secretPreview: minted.preview };
};
