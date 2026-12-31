import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";
import { buildExportJob } from "@/lib/server/exports";
import { GET as getJob } from "@/app/api/v1/exports/[id]/route";
import { GET as download } from "@/app/api/v1/exports/[id]/download/route";

/**
 * A finished export must be downloadable with what the API hands out, by
 * the keys that may read it. Only the database and authentication are
 * replaced; the routes, the service, and the archive on disk are real.
 */

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  job: {} as Record<string, unknown>,
}));

vi.mock("@/lib/server/cloud-feature", () => ({
  CLOUD_EXPORTS_DISABLED_BODY: {},
  isCloudExportsEnabled: () => true,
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
vi.mock("@/lib/db", () => {
  const exportJobs = { name: "export_job" };
  const evidenceEnvelopes = { name: "evidence_envelope" };
  let pages = 0;
  const rows = (table: unknown) => {
    if (table === exportJobs) return [state.job];
    // One page of envelopes, then the end of the cursor.
    return pages++ % 2 === 0
      ? [{ envelopeId: "env-1", envelope: { hello: "world" }, createdAt: new Date(0) }]
      : [];
  };
  const query = (result: unknown[]): unknown =>
    new Proxy(() => undefined, {
      get: (_target, key) =>
        key === "then"
          ? (resolve: (value: unknown[]) => void) => resolve(result)
          : () => query(result),
    });
  return {
    exportJobs,
    evidenceEnvelopes,
    agentRuns: {},
    db: {
      select: () => ({ from: (table: unknown) => query(rows(table)) }),
      update: () => ({
        set: (values: Record<string, unknown>) => {
          Object.assign(state.job, values);
          return query([]);
        },
      }),
    },
  };
});

const ORG_KEY = { orgId: "org-1", projectId: null, userId: "u" };
const projectKey = (projectId: string) => ({ ...ORG_KEY, projectId });
const params = { params: Promise.resolve({ id: "job-1" }) };

const readJob = () =>
  getJob(new Request("http://test/api/v1/exports/job-1"), params);
const fetchArchive = (token: string) =>
  download(
    new Request(`http://test/api/v1/exports/job-1/download?token=${token}`),
    params,
  );

beforeEach(async () => {
  state.apiKey = ORG_KEY;
  state.job = {
    id: "job-1",
    orgId: "org-1",
    projectId: "project-1",
    filter: {},
    includeAgentRunIndex: false,
    requestedByUserId: "u",
    status: "pending",
    downloadToken: null,
    expiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
  };
  await buildExportJob("job-1");
});

describe("export download", () => {
  it("serves a TAR that `tar` reads, using the token from the job", async () => {
    const { job } = await (await readJob()).json();
    const response = await fetchArchive(job.downloadToken);
    expect(response.status).toBe(200);
    const archive = Buffer.from(await response.arrayBuffer());
    const names = execFileSync("tar", ["-tf", "-"], { input: archive });
    expect(names.toString().trim()).toBe("env-1.evidence.json");
  });

  it.each([
    ["not ready", { status: "building" }],
    ["past expiry", { expiresAt: new Date(0) }],
  ])("returns no token for a job that is %s", async (_name, change) => {
    Object.assign(state.job, change);
    const { job } = await (await readJob()).json();
    expect(job.downloadToken).toBeNull();
  });

  it("lets a key of the job's project read the token", async () => {
    state.apiKey = projectKey("project-1");
    const { job } = await (await readJob()).json();
    expect(job.downloadToken).toEqual(expect.any(String));
  });

  it("hides the job from another project's key", async () => {
    state.apiKey = projectKey("project-2");
    expect((await readJob()).status).toBe(404);
    const token = String(state.job.downloadToken);
    expect((await fetchArchive(token)).status).toBe(404);
  });
});
