import type { WebhookEventType } from "@/lib/db/schema";

/** Every event a webhook can subscribe to, in display order. Client-safe:
 *  the `/cloud/webhooks` editor offers this list and the server checks
 *  requests against it. Typed as a record so a new event type does not
 *  compile until it is listed. */
const EVENTS: Record<WebhookEventType, true> = {
  "evidence.sealed": true,
  "evidence.verified": true,
  "evidence.expired": true,
  "agent_run.sealed": true,
  "anchor.job.settled": true,
  "signer.rotated": true,
  "signer.revoked": true,
  "compliance_report.generated": true,
};

export const WEBHOOK_EVENT_TYPES = Object.keys(EVENTS) as WebhookEventType[];
