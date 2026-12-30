import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";

/**
 * Whose API key may change organization-wide settings: the retention
 * window and the webhook endpoints. Only the database and the services on
 * top of it are replaced; the routes' own checks and error mapping run
 * as is.
 */

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  /** Every insert, update, delete, or transaction a route starts. */
  writes: [] as string[],
}));
const setRetentionPolicy = vi.hoisted(() => vi.fn());

const ROLES: Record<string, string> = {
  "olivia:org-1": "owner",
  "adam:org-1": "admin",
  "mia:org-1": "member",
};

vi.mock("@/lib/server/cloud-feature", () => ({
  CLOUD_DISABLED_BODY: {},
  CLOUD_WEBHOOKS_DISABLED_BODY: {},
  isCloudEvidenceEnabled: () => true,
  isCloudWebhooksEnabled: () => true,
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
vi.mock("@/lib/server/organizations", () => ({
  requireOrgRole: async (
    userId: string,
    orgId: string,
    allowed: string[] = ["owner", "admin"],
  ) => {
    const role = ROLES[`${userId}:${orgId}`];
    if (!role) throw new HttpError(404, "Organization not found");
    if (!allowed.includes(role)) throw new HttpError(403, "Forbidden");
    return role;
  },
}));
vi.mock("@/lib/server/evidence", () => ({
  requireOrgApiKey: (key: { orgId: string | null; scope: string }) => {
    if (!key.orgId || key.scope === "personal") {
      throw new HttpError(403, "Org key required", "org_scoped_key_required");
    }
    return key.orgId;
  },
}));
vi.mock("@/lib/server/retention", () => ({
  getEffectiveRetention: async () => ({ windowDays: 180, source: "default" }),
  setRetentionPolicy,
}));
vi.mock("@/lib/server/activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/server/webhooks", () => ({
  mintWebhookSecret: () => ({ plaintext: "whsec_x", sealed: "s", preview: "x" }),
}));
vi.mock("@/lib/db", () => {
  const endpoint = {
    id: "hook-1",
    orgId: "org-1",
    url: "https://example.com/hook",
    description: "",
    secretPreview: "x",
    createdAt: new Date(0),
    disabledAt: null,
    eventType: "evidence.sealed",
  };
  // Any chain of query-builder calls resolves to the one endpoint.
  const query = (): unknown =>
    new Proxy(() => undefined, {
      get: (_target, key) =>
        key === "then"
          ? (resolve: (rows: unknown[]) => void) => resolve([endpoint])
          : () => query(),
    });
  const write = (name: string) => () => {
    state.writes.push(name);
    return query();
  };
  const db = {
    select: () => query(),
    insert: write("insert"),
    update: write("update"),
    delete: write("delete"),
    transaction: async (run: (tx: unknown) => Promise<unknown>) => run(db),
  };
  return { db, webhookEndpoints: {}, webhookSubscriptions: {} };
});

import * as retention from "@/app/api/v1/retention/route";
import * as webhooks from "@/app/api/v1/webhooks/route";
import * as webhook from "@/app/api/v1/webhooks/[id]/route";
import * as rotate from "@/app/api/v1/webhooks/[id]/rotate_secret/route";

const orgKey = (userId: string) => ({
  id: "key-1",
  userId,
  orgId: "org-1" as string | null,
  projectId: null as string | null,
  scope: "org",
});

const request = (method: string, body?: unknown) =>
  new Request("http://localhost/api/v1", {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = { params: Promise.resolve({ id: "hook-1" }) };

const CHANGES: [string, () => Promise<Response>][] = [
  [
    "PATCH /api/v1/retention",
    () => retention.PATCH(request("PATCH", { windowDays: 1 })),
  ],
  [
    "POST /api/v1/webhooks",
    () =>
      webhooks.POST(
        request("POST", {
          url: "https://example.com/hook",
          events: ["evidence.sealed"],
        }),
      ),
  ],
  [
    "PATCH /api/v1/webhooks/[id]",
    () =>
      webhook.PATCH(
        request("PATCH", {
          url: "https://example.com/other",
          events: ["evidence.sealed"],
        }),
        params,
      ),
  ],
  [
    "DELETE /api/v1/webhooks/[id]",
    () => webhook.DELETE(request("DELETE"), params),
  ],
  [
    "POST /api/v1/webhooks/[id]/rotate_secret",
    () => rotate.POST(request("POST"), params),
  ],
];

const changed = () =>
  state.writes.length + setRetentionPolicy.mock.calls.length > 0;

beforeEach(() => {
  state.apiKey = null;
  state.writes = [];
  setRetentionPolicy.mockReset();
});

describe.each(CHANGES)("%s", (_name, send) => {
  it("refuses a key minted by a plain member", async () => {
    state.apiKey = orgKey("mia");
    expect((await send()).status).toBe(403);
    expect(changed()).toBe(false);
  });

  it("refuses the key of someone who has left the organization", async () => {
    state.apiKey = orgKey("former");
    expect((await send()).status).toBe(404);
    expect(changed()).toBe(false);
  });

  it("refuses a project key, even an owner's", async () => {
    state.apiKey = { ...orgKey("olivia"), projectId: "p-1", scope: "project" };
    expect((await send()).status).toBe(403);
    expect(changed()).toBe(false);
  });

  it.each(["olivia", "adam"])("accepts the key of %s", async (userId) => {
    state.apiKey = orgKey(userId);
    expect((await send()).status).toBe(200);
    expect(changed()).toBe(true);
  });
});

describe("reading with a plain member's key", () => {
  it("still returns the retention window and the webhooks", async () => {
    state.apiKey = orgKey("mia");
    expect((await retention.GET(request("GET"))).status).toBe(200);
    expect((await webhooks.GET(request("GET"))).status).toBe(200);
    expect((await webhook.GET(request("GET"), params)).status).toBe(200);
  });
});

describe("the webhook URL rule", () => {
  const url = "http://example.com/hook";
  it("is the same for creating and editing", async () => {
    state.apiKey = orgKey("olivia");
    const answers = [
      await webhooks.POST(request("POST", { url, events: ["evidence.sealed"] })),
      await webhook.PATCH(request("PATCH", { url }), params),
    ];
    for (const answer of answers) {
      expect(answer.status).toBe(400);
      expect(await answer.json()).toEqual({
        error: "url must be an https:// URL on a public host",
        code: "bad_request",
      });
    }
    expect(changed()).toBe(false);
  });
});
