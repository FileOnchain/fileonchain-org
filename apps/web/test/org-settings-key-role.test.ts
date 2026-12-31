import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";

/**
 * Who may change organization-wide settings: the retention window and the
 * webhook endpoints, with an API key or, for webhooks, signed in. Only the database and the services on
 * top of it are replaced; the routes' own checks and error mapping run
 * as is.
 */

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  /** The signed-in user, for the session routes. */
  userId: null as string | null,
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
  requireUser: async () => {
    if (!state.userId) throw Response.json({}, { status: 401 });
    return state.userId;
  },
  asRouteError: (error: unknown) => {
    if (error instanceof Response) return error;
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
import * as sessionWebhooks from "@/app/api/organizations/[id]/webhooks/route";
import * as sessionWebhook from "@/app/api/organizations/[id]/webhooks/[webhookId]/route";
import * as sessionRotate from "@/app/api/organizations/[id]/webhooks/[webhookId]/rotate_secret/route";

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

/** What the /cloud/webhooks page sends: a session, never an API key. */
const sessionParams = {
  params: Promise.resolve({ id: "org-1", webhookId: "hook-1" }),
};
const SESSION_CHANGES: [string, () => Promise<Response>][] = [
  [
    "POST /api/organizations/[id]/webhooks",
    () =>
      sessionWebhooks.POST(
        request("POST", {
          url: "https://example.com/hook",
          events: ["evidence.sealed"],
        }),
        sessionParams,
      ),
  ],
  [
    "DELETE /api/organizations/[id]/webhooks/[webhookId]",
    () => sessionWebhook.DELETE(request("DELETE"), sessionParams),
  ],
  [
    "POST /api/organizations/[id]/webhooks/[webhookId]/rotate_secret",
    () => sessionRotate.POST(request("POST"), sessionParams),
  ],
];

const changed = () =>
  state.writes.length + setRetentionPolicy.mock.calls.length > 0;

beforeEach(() => {
  state.apiKey = null;
  state.userId = null;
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

describe.each(SESSION_CHANGES)("%s", (_name, send) => {
  it.each([
    ["someone signed out, API key or not", null, 401],
    ["a plain member", "mia", 403],
    ["someone outside the organization", "former", 404],
  ])("refuses %s", async (_who, userId, status) => {
    state.apiKey = orgKey("olivia");
    state.userId = userId;
    expect((await send()).status).toBe(status);
    expect(changed()).toBe(false);
  });

  it.each(["olivia", "adam"])("accepts %s", async (userId) => {
    state.userId = userId;
    expect((await send()).status).toBe(200);
    expect(changed()).toBe(true);
  });
});

describe("the signing secret", () => {
  it("is returned to the page on create and on rotate", async () => {
    state.userId = "olivia";
    for (const [name, send] of SESSION_CHANGES) {
      if (name.startsWith("DELETE")) continue;
      expect(await (await send()).json()).toMatchObject({ secret: "whsec_x" });
    }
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
  it("is the same for creating and editing, by key and by session", async () => {
    state.apiKey = orgKey("olivia");
    state.userId = "olivia";
    const answers = [
      await webhooks.POST(request("POST", { url, events: ["evidence.sealed"] })),
      await webhook.PATCH(request("PATCH", { url }), params),
      await sessionWebhooks.POST(
        request("POST", { url, events: ["evidence.sealed"] }),
        sessionParams,
      ),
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
