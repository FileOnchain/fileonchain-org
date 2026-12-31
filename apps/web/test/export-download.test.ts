import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";
import { buildExportJob } from "@/lib/server/exports";
import { DELETE as deleteJob, GET as getJob } from "@/app/api/v1/exports/[id]/route";
import { GET as download } from "@/app/api/v1/exports/[id]/download/route";
import { DELETE as sessionDelete } from "@/app/api/organizations/[id]/exports/[exportId]/route";
import {
  GET as sessionDownload,
  HEAD as sessionCheck,
} from "@/app/api/organizations/[id]/exports/[exportId]/download/route";

/**
 * A finished export must be downloadable with what the API hands out, by
 * the keys that may read it, and from the dashboard by a signed-in owner
 * or admin. Only the database and authentication are
 * replaced; the routes, the service, and the archive on disk are real.
 */

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  /** The signed-in user, for the session routes. */
  userId: null as string | null,
  job: {} as Record<string, unknown>,
  deleted: false,
}));

const ROLES: Record<string, string> = {
  "olivia:org-1": "owner",
  "adam:org-1": "admin",
  "mia:org-1": "member",
  "olivia:org-2": "owner",
};

vi.mock("@/lib/server/cloud-feature", () => ({
  CLOUD_EXPORTS_DISABLED_BODY: {},
  isCloudExportsEnabled: () => true,
}));
vi.mock("@/lib/server/api-keys", () => ({
  authenticateApiKey: async () => state.apiKey,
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
vi.mock("drizzle-orm", async (original) => ({
  ...(await original<typeof import("drizzle-orm")>()),
  // Conditions become plain data, so the fake database can apply them.
  eq: (column: unknown, value: unknown) => ({ column, value }),
  and: (...conditions: unknown[]) => conditions,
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
vi.mock("@/lib/server/activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/db", () => {
  const exportJobs = { name: "export_job", id: "id", orgId: "orgId" };
  const evidenceEnvelopes = { name: "evidence_envelope" };
  let pages = 0;
  const rows = (table: unknown) => {
    if (table === exportJobs) return state.deleted ? [] : [state.job];
    // One page of envelopes, then the end of the cursor.
    return pages++ % 2 === 0
      ? [{ envelopeId: "env-1", envelope: { hello: "world" }, createdAt: new Date(0) }]
      : [];
  };
  type Condition = { column: string; value: unknown };
  const query = (result: unknown[]): unknown =>
    new Proxy(() => undefined, {
      get: (_target, key) => {
        if (key === "then")
          return (resolve: (value: unknown[]) => void) => resolve(result);
        if (key !== "where") return () => query(result);
        return (where: Condition | Condition[]) => {
          const misses = [where]
            .flat()
            .some((c) => c?.column === "orgId" && c.value !== state.job.orgId);
          return query(misses ? [] : result);
        };
      },
    });
  return {
    exportJobs,
    evidenceEnvelopes,
    agentRuns: {},
    db: {
      select: () => ({ from: (table: unknown) => query(rows(table)) }),
      update: () => ({
        set: (values: Record<string, unknown>) => {
          if (state.deleted) return query([]);
          Object.assign(state.job, values);
          return query([state.job]);
        },
      }),
      delete: () => {
        state.deleted = true;
        return query([state.job]);
      },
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
  state.userId = null;
  state.deleted = false;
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

/** What the /cloud/exports page sends: a session, never an API key. */
const sessionParams = (orgId = "org-1") => ({
  params: Promise.resolve({ id: orgId, exportId: "job-1" }),
});
const sessionRequest = (method: string) =>
  new Request("http://test/api/organizations/org-1/exports/job-1", { method });
const SESSION_CALLS = [
  ["GET download", (orgId?: string) => sessionDownload(sessionRequest("GET"), sessionParams(orgId))],
  ["HEAD download", (orgId?: string) => sessionCheck(sessionRequest("HEAD"), sessionParams(orgId))],
  ["DELETE", (orgId?: string) => sessionDelete(sessionRequest("DELETE"), sessionParams(orgId))],
] as const;

describe.each(SESSION_CALLS)("the dashboard's %s", (_name, send) => {
  it.each([
    ["someone signed out, API key or not", null, 401],
    ["a plain member", "mia", 403],
    ["someone outside the organization", "former", 404],
  ])("refuses %s", async (_who, userId, status) => {
    state.userId = userId;
    expect((await send()).status).toBe(status);
    expect(state.deleted).toBe(false);
  });

  it("does not reach another organization's export", async () => {
    state.userId = "olivia";
    expect((await send("org-2")).status).toBe(404);
    expect(state.deleted).toBe(false);
  });

  it.each(["olivia", "adam"])("accepts %s", async (userId) => {
    state.userId = userId;
    expect((await send()).status).toBe(200);
  });
});

describe("the dashboard download", () => {
  beforeEach(() => {
    state.userId = "olivia";
  });

  it("serves the whole archive as an attachment, without a token", async () => {
    const response = await sessionDownload(sessionRequest("GET"), sessionParams());
    const archive = Buffer.from(await response.arrayBuffer());
    expect(response.headers.get("content-length")).toBe(String(archive.length));
    expect(response.headers.get("content-disposition")).toContain("attachment");
    const names = execFileSync("tar", ["-tf", "-"], { input: archive });
    expect(names.toString().trim()).toBe("env-1.evidence.json");
  });

  it.each([
    ["not ready", () => Object.assign(state.job, { status: "building" }), 409],
    ["expired", () => Object.assign(state.job, { expiresAt: new Date(0) }), 410],
    ["missing its archive", () => rmSync(String(state.job.filePath)), 410],
  ])("refuses an export that is %s", async (_name, change, status) => {
    change();
    for (const send of [sessionDownload, sessionCheck]) {
      // The expiry check marks the row, and both answers must agree.
      expect((await send(sessionRequest("GET"), sessionParams())).status).toBe(status);
    }
  });
});

describe("deleting an export", () => {
  it.each([
    ["by session", () => sessionDelete(sessionRequest("DELETE"), sessionParams())],
    ["by API key", () => deleteJob(new Request("http://test"), params)],
  ])("removes the job and the archive %s", async (_name, send) => {
    state.userId = "olivia";
    const file = String(state.job.filePath);
    expect(existsSync(file)).toBe(true);
    expect((await send()).status).toBe(200);
    expect(state.deleted).toBe(true);
    expect(existsSync(file)).toBe(false);
    expect((await readJob()).status).toBe(404);
  });

  it("leaves no archive when the build finishes after the delete", async () => {
    const file = String(state.job.filePath);
    rmSync(file);
    const build = buildExportJob("job-1");
    state.deleted = true;
    await build;
    expect(existsSync(file)).toBe(false);
  });
});
