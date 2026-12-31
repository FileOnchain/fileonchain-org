import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { HttpError } from "@/lib/server/http-error";
import { logActivity } from "@/lib/server/activity";
import { enqueueWebhookDeliveries } from "@/lib/server/webhooks";
import { isUniqueViolation } from "@/lib/server/preferences";
import {
  db,
  agentRuns,
  evidenceEnvelopes,
} from "@/lib/db";
import {
  submitEvidence,
  readableEnvelopes,
  requireOrgApiKey,
  type OrgApiKey,
  type SubmitEvidenceInput,
} from "@/lib/server/evidence";
import type { EvidenceEnvelope } from "@fileonchain/verify";

export type { EvidenceEnvelope };

/**
 * Agent-run service — wraps the Cloud evidence store with run-shaped reads
 * and a convenience submit that validates the envelope carries an
 * `org.fileonchain.agent` profile. When `serverSign` is set the Cloud adds
 * an envelope signature with the org's `service` signer (see
 * `lib/server/cloud-signer.ts`) before storage.
 *
 * Every envelope stored through this path is also a row in
 * `evidence_envelope` — there is no second copy. The agent-run row is
 * just the `(runId, agentId, envelopeId)` join key plus an audit trail.
 */

/** Inputs for `submitAgentRun`. `serverSign` opts into Cloud envelope
 *  sealing with the org's `service` signer. */
export interface SubmitAgentRunInput {
  envelope: EvidenceEnvelope;
  serverSign?: boolean;
}

export const submitAgentRun = async (
  apiKey: OrgApiKey,
  { envelope, serverSign = false }: SubmitAgentRunInput,
) => {
  const orgId = requireOrgApiKey(apiKey);

  // The envelope MUST carry the Agent Evidence Profile id so the run row
  // is meaningful. We validate this before storage so a misuse gets a 400,
  // not a silently-misclassified envelope.
  if (envelope.profile !== "org.fileonchain.agent/v1") {
    throw new HttpError(
      400,
      "Agent-run submission requires an envelope with profile 'org.fileonchain.agent/v1'",
      "bad_request",
    );
  }

  // Pull runId + agentId from the agent claims namespace. The profile
  // guarantees the namespace + required keys at validation time (see
  // `validateAgentClaims` in @fileonchain/agent-profile).
  const runClaims = (envelope.claims as Record<string, Record<string, unknown>> | undefined)?.[
    "org.fileonchain.agent"
  ];
  const runId = typeof runClaims?.runId === "string" ? runClaims.runId : null;
  const agentId = typeof runClaims?.agentId === "string" ? runClaims.agentId : null;
  if (!runId || !agentId) {
    throw new HttpError(
      400,
      "Agent claims must include runId and agentId",
      "bad_request",
    );
  }

  const submit = await submitEvidence(apiKey, {
    envelope,
    serverSign,
  } as SubmitEvidenceInput);

  const runRowId = crypto.randomUUID();
  try {
    await db.insert(agentRuns).values({
      id: runRowId,
      orgId,
      userId: apiKey.userId,
      runId,
      agentId,
      envelopeId: submit.envelopeId,
    });
  } catch (error) {
    // The unique index on (orgId, runId, envelopeId) catches duplicate
    // resubmits — same caller, same run, same envelope. Surface that as
    // 409 rather than a generic 500. Other DB errors (connection
    // drops, FK violations, schema drift) bubble up so the caller sees
    // a real 5xx rather than a misleading 409 conflict — the previous
    // `catch {}` masked every error as a duplicate and turned outages
    // into silent re-submissions.
    if (isUniqueViolation(error)) {
      throw new HttpError(
        409,
        `Agent run already recorded for runId=${runId} agentId=${agentId}`,
        "conflict",
      );
    }
    throw error;
  }

  await logActivity(apiKey.userId, "agent_run_sealed", {
    envelopeId: submit.envelopeId,
    runId,
    agentId,
  });

  // Webhook fan-out — reuses the envelope id so consumers can correlate
  // a run-sealed event with the evidence.sealed event of the same row.
  void enqueueWebhookDeliveries(orgId, "agent_run.sealed", submit.envelopeId, {
    runId,
    agentId,
    envelopeId: submit.envelopeId,
  });

  return { runId, agentId, envelopeId: submit.envelopeId };
};

/** Return one agent run + the envelopes sealed under it, newest first. A
 *  run can hold envelopes of several projects: a project key gets its own
 *  project's only, and 404 when there are none, as for a missing run. */
export const getAgentRun = async (
  apiKey: OrgApiKey,
  runId: string,
) => {
  const rows = await db
    .select({ agentId: agentRuns.agentId, envelope: evidenceEnvelopes })
    .from(agentRuns)
    .innerJoin(evidenceEnvelopes, eq(agentRuns.envelopeId, evidenceEnvelopes.id))
    .where(and(eq(agentRuns.runId, runId), readableEnvelopes(apiKey)))
    .orderBy(desc(agentRuns.createdAt));
  if (rows.length === 0) {
    throw new HttpError(404, "Agent run not found", "not_found");
  }
  return {
    runId,
    agentId: rows[0]!.agentId,
    envelopes: rows.map((row) => row.envelope),
  };
};
