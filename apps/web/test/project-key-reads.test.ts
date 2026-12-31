import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";
import { GET as search } from "@/app/api/v1/evidence/route";
import { GET as readEnvelope } from "@/app/api/v1/evidence/[id]/route";
import { GET as readRun } from "@/app/api/v1/agent-runs/[runId]/route";
import { POST as verify } from "@/app/api/v1/verify/route";

/**
 * A project key reads its own project's envelopes; an org key reads the
 * whole org. Only authentication and the database connection are replaced:
 * the routes and services are real, and the tests look at the condition of
 * the queries they send. The database finds nothing, so a read by id must
 * answer 404.
 */

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  queries: [] as { sql: string; params: unknown[] }[],
}));

vi.mock("@/lib/server/cloud-feature", () => ({
  CLOUD_DISABLED_BODY: {},
  isCloudEvidenceEnabled: () => true,
}));
vi.mock("@/lib/server/api-keys", () => ({
  authenticateApiKey: async () => state.apiKey,
}));
vi.mock("@/lib/auth", () => ({
  asRouteError: (error: unknown) => {
    if (error instanceof HttpError) return error.toResponse();
    throw error;
  },
}));
vi.mock("@/lib/server/activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/server/webhooks", () => ({ enqueueWebhookDeliveries: vi.fn() }));
vi.mock("@/lib/server/cloud-signer", () => ({}));
vi.mock("@/lib/server/projects", () => ({}));
vi.mock("@/lib/server/retention", () => ({}));
vi.mock("@/lib/server/quotas", () => ({}));
vi.mock("@/lib/server/preferences", () => ({}));
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  const db = drizzle(async (sql, params) => {
    state.queries.push({ sql, params });
    return { rows: [] };
  });
  return { ...schema, db };
});

const ORG_KEY = { id: "key", userId: "u", orgId: "org-1", projectId: null, scope: "org" };
const PROJECT_KEY = { ...ORG_KEY, projectId: "project-1", scope: "project" };

const get = (path: string) => new Request(`http://test/api/v1/${path}`);
const READS: [name: string, call: () => Promise<Response>, status: number][] = [
  ["the list of recent envelopes", () => search(get("evidence")), 200],
  ["a search", () => search(get("evidence?query=hello")), 200],
  [
    "one envelope",
    () => readEnvelope(get("evidence/env-1"), { params: Promise.resolve({ id: "env-1" }) }),
    404,
  ],
  [
    "an agent run",
    () => readRun(get("agent-runs/run-1"), { params: Promise.resolve({ runId: "run-1" }) }),
    404,
  ],
  [
    "a verification by envelope id",
    () =>
      verify(
        new Request("http://test/api/v1/verify", {
          method: "POST",
          body: JSON.stringify({ envelopeId: "env-1" }),
        }),
      ),
    404,
  ],
];

/** The value a query compares an `evidence_envelope` column with. */
const comparedWith = (column: string): unknown => {
  const [query] = state.queries;
  const match = new RegExp(`"evidence_envelope"\\."${column}" = \\$(\\d+)`).exec(query.sql);
  return match ? query.params[Number(match[1]) - 1] : undefined;
};

beforeEach(() => {
  state.queries = [];
});

describe.each(READS)("%s", (_name, call, status) => {
  it("is limited to the project of a project key", async () => {
    state.apiKey = PROJECT_KEY;
    expect((await call()).status).toBe(status);
    expect(state.queries).toHaveLength(1);
    expect(comparedWith("org_id")).toBe("org-1");
    expect(comparedWith("project_id")).toBe("project-1");
  });

  it("covers the whole org for an org key", async () => {
    state.apiKey = ORG_KEY;
    expect((await call()).status).toBe(status);
    expect(state.queries).toHaveLength(1);
    expect(comparedWith("org_id")).toBe("org-1");
    expect(comparedWith("project_id")).toBeUndefined();
  });

  it("refuses a personal key", async () => {
    state.apiKey = { ...ORG_KEY, orgId: null, scope: "personal" };
    expect((await call()).status).toBe(403);
    expect(state.queries).toHaveLength(0);
  });
});
