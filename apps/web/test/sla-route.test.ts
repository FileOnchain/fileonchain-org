import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";

/**
 * Who may change an organization's service levels through
 * `PATCH /api/v1/sla`. Only the database-backed services are replaced;
 * the route's own auth order, body parsing, and error mapping run as is.
 */

type Key = {
  userId: string;
  orgId: string | null;
  projectId: string | null;
  scope: "personal" | "org" | "project";
};

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  sessionUserId: null as string | null,
}));
const updateOrgSla = vi.hoisted(() => vi.fn());

const ROLES: Record<string, string> = {
  "olivia:org-1": "owner",
  "adam:org-1": "admin",
  "mia:org-1": "member",
};

vi.mock("@/lib/server/cloud-feature", () => ({
  CLOUD_COMPLIANCE_DISABLED_BODY: {},
  isCloudComplianceEnabled: () => true,
}));
vi.mock("@/lib/server/api-keys", () => ({
  authenticateApiKey: async () => state.apiKey,
}));
vi.mock("@/lib/auth", () => ({
  requireUser: async () => {
    if (!state.sessionUserId) throw new HttpError(401, "Unauthorized");
    return state.sessionUserId;
  },
  asRouteError: (error: unknown) => {
    if (error instanceof HttpError) return error.toResponse();
    throw error;
  },
}));
vi.mock("@/lib/server/organizations", () => ({
  requireOrgRole: async (userId: string, orgId: string, allowed: string[]) => {
    const role = ROLES[`${userId}:${orgId}`];
    if (!role) throw new HttpError(404, "Organization not found");
    if (!allowed.includes(role)) throw new HttpError(403, "Forbidden");
    return role;
  },
}));
vi.mock("@/lib/server/compliance", () => ({
  ensureOrgSla: vi.fn(),
  updateOrgSla,
}));

import { PATCH } from "@/app/api/v1/sla/route";

const orgKey = (userId: string): Key => ({
  userId,
  orgId: "org-1",
  projectId: null,
  scope: "org",
});

const patchSla = (body: unknown) =>
  PATCH(
    new Request("http://localhost/api/v1/sla", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  state.apiKey = null;
  state.sessionUserId = null;
  updateOrgSla.mockReset();
  updateOrgSla.mockImplementation(async (orgId: string, patch: object) => ({
    orgId,
    tier: "free",
    monthlyEnvelopesLimit: null,
    monthlyAnchorsLimit: null,
    monthlyUptimePct: 9900,
    settlementLatencyP95Ms: 60000,
    ...JSON.parse(JSON.stringify(patch)),
    updatedAt: new Date(0),
  }));
});

describe("PATCH /api/v1/sla with an API key", () => {
  it("refuses a key minted by a plain member", async () => {
    state.apiKey = orgKey("mia");
    expect((await patchSla({ tier: "enterprise" })).status).toBe(403);
    expect(updateOrgSla).not.toHaveBeenCalled();
  });

  it("refuses the key of someone who has left the organization", async () => {
    state.apiKey = orgKey("former");
    expect((await patchSla({ tier: "enterprise" })).status).toBe(404);
    expect(updateOrgSla).not.toHaveBeenCalled();
  });

  it("refuses a project key, even an owner's", async () => {
    state.apiKey = { ...orgKey("olivia"), projectId: "p-1", scope: "project" };
    expect((await patchSla({ tier: "enterprise" })).status).toBe(403);
    expect(updateOrgSla).not.toHaveBeenCalled();
  });

  it("does not accept a personal key in place of a session", async () => {
    state.apiKey = { ...orgKey("olivia"), orgId: null, scope: "personal" };
    const response = await patchSla({ orgId: "org-1", tier: "team" });
    expect(response.status).toBe(401);
    expect(updateOrgSla).not.toHaveBeenCalled();
  });

  it.each(["olivia", "adam"])("applies the patch for %s", async (userId) => {
    state.apiKey = orgKey(userId);
    const response = await patchSla({ tier: "team" });
    expect(response.status).toBe(200);
    expect(updateOrgSla).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ tier: "team" }),
      userId,
    );
  });
});

describe("PATCH /api/v1/sla with a session", () => {
  it("applies the patch sent next to orgId", async () => {
    state.sessionUserId = "adam";
    const response = await patchSla({
      orgId: "org-1",
      tier: "team",
      monthlyAnchorsLimit: 500,
    });
    expect(response.status).toBe(200);
    expect((await response.json()).sla).toMatchObject({
      tier: "team",
      monthlyAnchorsLimit: 500,
    });
    expect(updateOrgSla).toHaveBeenCalledWith(
      "org-1",
      expect.objectContaining({ tier: "team", monthlyAnchorsLimit: 500 }),
      "adam",
    );
  });

  it("refuses a plain member", async () => {
    state.sessionUserId = "mia";
    const response = await patchSla({ orgId: "org-1", tier: "team" });
    expect(response.status).toBe(403);
    expect(updateOrgSla).not.toHaveBeenCalled();
  });

  it("asks for orgId when the body has none", async () => {
    state.sessionUserId = "adam";
    expect((await patchSla({ tier: "team" })).status).toBe(400);
  });
});
