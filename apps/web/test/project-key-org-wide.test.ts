import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";
import { GET as listReports } from "@/app/api/v1/compliance-reports/route";
import { GET as readReport } from "@/app/api/v1/compliance-reports/[id]/route";
import { GET as listEndpoints } from "@/app/api/v1/webhooks/route";
import { GET as readEndpoint } from "@/app/api/v1/webhooks/[id]/route";
import { GET as listDeliveries } from "@/app/api/v1/webhooks/[id]/deliveries/route";
import { POST as redeliver } from "@/app/api/v1/webhooks/deliveries/[id]/redeliver/route";

/**
 * Compliance reports and webhooks cover every project of an org, so a
 * project key gets a 403 before anything is read.
 */

const state = vi.hoisted(() => ({ reads: 0 }));

vi.mock("@/lib/server/cloud-feature", () => ({
  isCloudComplianceEnabled: () => true,
  isCloudWebhooksEnabled: () => true,
}));
vi.mock("@/lib/server/api-keys", () => ({
  authenticateApiKey: async () => ({
    id: "key",
    userId: "u",
    orgId: "org-1",
    projectId: "project-1",
    scope: "project",
  }),
}));
vi.mock("@/lib/auth", () => ({
  asRouteError: (error: unknown) => {
    if (error instanceof HttpError) return error.toResponse();
    throw error;
  },
}));
const read = vi.hoisted(() => async () => {
  state.reads += 1;
  return [];
});
vi.mock("@/lib/server/compliance", () => ({
  listComplianceReports: read,
  getComplianceReport: read,
}));
vi.mock("@/lib/server/webhook-endpoints", () => ({
  listWebhooks: read,
  getWebhook: read,
}));
vi.mock("@/lib/server/webhooks", () => ({ dispatchDelivery: read }));
vi.mock("@/lib/server/organizations", () => ({}));
vi.mock("@/lib/server/activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    select: () => {
      state.reads += 1;
      throw new Error("read the database");
    },
  },
}));

const request = (path: string, method = "GET") =>
  new Request(`http://test/api/v1/${path}`, { method });
const params = { params: Promise.resolve({ id: "id-1" }) };

const CALLS: [name: string, call: () => Promise<Response>][] = [
  ["list compliance reports", () => listReports(request("compliance-reports"))],
  ["read a compliance report", () => readReport(request("compliance-reports/id-1"), params)],
  ["list webhooks", () => listEndpoints(request("webhooks"))],
  ["read a webhook", () => readEndpoint(request("webhooks/id-1"), params)],
  ["list deliveries", () => listDeliveries(request("webhooks/id-1/deliveries"), params)],
  ["redeliver", () => redeliver(request("webhooks/deliveries/id-1/redeliver", "POST"), params)],
];

beforeEach(() => {
  state.reads = 0;
});

describe.each(CALLS)("a project key asking to %s", (_name, call) => {
  it("is refused before anything is read", async () => {
    expect((await call()).status).toBe(403);
    expect(state.reads).toBe(0);
  });
});
