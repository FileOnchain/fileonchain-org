import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";
import { POST as createJob } from "@/app/api/v1/exports/route";
import { DELETE as deleteJob, GET as getJob } from "@/app/api/v1/exports/[id]/route";
import { GET as download } from "@/app/api/v1/exports/[id]/download/route";
import { DELETE as sessionDelete } from "@/app/api/organizations/[id]/exports/[exportId]/route";
import {
  GET as sessionDownload,
  HEAD as sessionCheck,
} from "@/app/api/organizations/[id]/exports/[exportId]/download/route";

/**
 * An export must be downloadable with what the API hands out, by the keys
 * that may read it, and from the dashboard by a signed-in owner or admin,
 * on any server instance. Only authentication and the database connection
 * are replaced: the routes and the service are real, and the queries they
 * send are kept in `state.queries`.
 */

const state = vi.hoisted(() => ({
  apiKey: null as unknown,
  /** The signed-in user, for the session routes. */
  userId: null as string | null,
  job: {} as Record<string, unknown>,
  deleted: false,
  /** Envelope pages, handed out in order. */
  pages: [] as unknown[][][],
  queries: [] as { sql: string; params: unknown[] }[],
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
vi.mock("@/lib/server/projects", () => ({ getProjectOrgId: async () => "org-1" }));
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
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const { getTableColumns } = await import("drizzle-orm");
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  const db = drizzle(async (sql, params) => {
    state.queries.push({ sql, params });
    if (sql.startsWith("delete")) state.deleted = true;
    if (!sql.startsWith("select")) return { rows: [] };
    if (/ from "evidence_envelope"/.test(sql)) return { rows: state.pages.shift() ?? [] };
    if (state.deleted || !params.includes(state.job.orgId)) return { rows: [] };
    const columns = Object.keys(getTableColumns(schema.exportJobs));
    return { rows: [columns.map((column) => state.job[column] ?? null)] };
  });
  return { ...schema, db };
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

const envelopeRow = (id: string) => [id, { hello: "world" }, "2026-01-01 00:00:00.123456+00"];
const post = (body: unknown) =>
  createJob(
    new Request("http://test/api/v1/exports", { method: "POST", body: JSON.stringify(body) }),
  );
const lastQuery = (start: string) =>
  state.queries.findLast((query) => query.sql.startsWith(start));

beforeEach(() => {
  state.apiKey = ORG_KEY;
  state.userId = null;
  state.deleted = false;
  state.queries = [];
  state.pages = [[envelopeRow("env-1")]];
  state.job = {
    id: "job-1",
    orgId: "org-1",
    projectId: "project-1",
    filter: {},
    includeAgentRunIndex: false,
    requestedByUserId: "u",
    status: "ready",
    downloadToken: "token-1",
    envelopeCount: 1,
    byteSize: 0,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    createdAt: new Date().toISOString(),
  };
});

describe("export download", () => {
  it("serves a TAR that `tar` reads, using the token from the job", async () => {
    const { job } = await (await readJob()).json();
    const response = await fetchArchive(job.downloadToken);
    expect(response.status).toBe(200);
    const archive = Buffer.from(await response.arrayBuffer());
    const names = execFileSync("tar", ["-tf", "-"], { input: archive });
    expect(names.toString().trim()).toBe("env-1.evidence.json");
    expect(lastQuery("update")?.params).toContain(archive.length);
  });

  it("pages on the full timestamp, so no envelope is read twice", async () => {
    const ids = Array.from({ length: 201 }, (_, i) => `env-${i}`);
    state.pages = [ids.slice(0, 200).map(envelopeRow), ids.slice(200).map(envelopeRow)];
    const archive = Buffer.from(await (await fetchArchive("token-1")).arrayBuffer());
    const names = execFileSync("tar", ["-tf", "-"], { input: archive });
    expect(names.toString().trim().split("\n")).toHaveLength(201);
    const second = state.queries.filter((q) => q.sql.includes(' from "evidence_envelope"'))[1];
    expect(second.params).toEqual(
      expect.arrayContaining(["2026-01-01 00:00:00.123456+00", "env-199"]),
    );
  });

  it.each([
    ["not ready", { status: "building" }, 409],
    ["past expiry", { expiresAt: new Date(0).toISOString() }, 410],
  ])("refuses a job that is %s", async (_name, change, status) => {
    Object.assign(state.job, change);
    const { job } = await (await readJob()).json();
    expect(job.downloadToken).toBeNull();
    expect((await fetchArchive("token-1")).status).toBe(status);
  });

  it("lets a key of the job's project read the token", async () => {
    state.apiKey = projectKey("project-1");
    const { job } = await (await readJob()).json();
    expect(job.downloadToken).toBe("token-1");
  });

  it("hides the job from another project's key", async () => {
    state.apiKey = projectKey("project-2");
    expect((await readJob()).status).toBe(404);
    expect((await fetchArchive("token-1")).status).toBe(404);
  });
});

describe("export creation", () => {
  it("answers with a ready job, with no work left after the response", async () => {
    expect(await (await post({})).json()).toEqual({
      jobId: expect.any(String),
      status: "ready",
    });
    expect(lastQuery("insert")?.params).toContain("ready");
  });

  it.each([
    ["the whole org for an org key naming no project", ORG_KEY, {}, null],
    ["one project for an org key naming it", ORG_KEY, { project: "project-1" }, "project-1"],
    ["its own project for a project key", projectKey("project-1"), {}, "project-1"],
  ])("covers %s", async (_name, key, body, projectId) => {
    state.apiKey = key;
    await post(body);
    const counted = lastQuery("insert")!;
    state.job.projectId = projectId;
    await (await fetchArchive("token-1")).arrayBuffer();
    const read = lastQuery('select "id", "envelope"')!;
    for (const query of [counted, read]) {
      if (projectId) {
        expect(query.sql).toContain('"evidence_envelope"."project_id" =');
        expect(query.params).toContain(projectId);
      } else {
        // No condition on the project column, not even `is null`.
        expect(query.sql).not.toContain('"evidence_envelope"."project_id"');
      }
    }
  });

  it("applies signerIds to the count and to the archive", async () => {
    const signerIds = ["did:key:a", "did:key:b"];
    await post({ filter: { signerIds } });
    expect(lastQuery("insert")?.sql).toContain("-> 'signers' ?|");
    expect(lastQuery("insert")?.params).toContainEqual(signerIds);

    state.job.filter = { signerIds };
    await (await fetchArchive("token-1")).arrayBuffer();
    const read = state.queries.find((q) => q.sql.includes(' from "evidence_envelope"') && q.sql.startsWith("select"));
    expect(read?.sql).toContain("-> 'signers' ?|");
    expect(read?.params).toContainEqual(signerIds);
  });

  it.each([
    { from: "not a date" },
    { to: 5 },
    { profile: ["x"] },
    { signerIds: "did:key:a" },
    { signerIds: [1] },
  ])("refuses the filter %j instead of exporting more", async (filter) => {
    expect((await post({ filter })).status).toBe(400);
    expect(state.queries).toEqual([]);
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
    expect(response.headers.get("content-disposition")).toContain("attachment");
    const archive = Buffer.from(await response.arrayBuffer());
    const names = execFileSync("tar", ["-tf", "-"], { input: archive });
    expect(names.toString().trim()).toBe("env-1.evidence.json");
    expect(lastQuery("update")?.params).toContain(archive.length);
  });

  it("is checked first without building the archive", async () => {
    const response = await sessionCheck(sessionRequest("HEAD"), sessionParams());
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(state.queries.some((q) => q.sql.includes('"evidence_envelope"'))).toBe(false);
  });

  it.each([
    ["not ready", { status: "building" }, 409],
    ["past expiry", { expiresAt: new Date(0).toISOString() }, 410],
    ["marked expired", { status: "expired" }, 410],
  ])("refuses an export that is %s", async (_name, change, status) => {
    Object.assign(state.job, change);
    for (const send of [sessionDownload, sessionCheck]) {
      expect((await send(sessionRequest("GET"), sessionParams())).status).toBe(status);
    }
  });
});

describe("deleting an export", () => {
  it.each([
    ["by session", () => sessionDelete(sessionRequest("DELETE"), sessionParams())],
    ["by API key", () => deleteJob(new Request("http://test"), params)],
  ])("removes the job, and its token with it, %s", async (_name, send) => {
    state.userId = "olivia";
    expect((await send()).status).toBe(200);
    expect(lastQuery("delete")).toEqual({
      sql: 'delete from "export_job" where "export_job"."id" = $1',
      params: ["job-1"],
    });
    expect((await readJob()).status).toBe(404);
    expect((await fetchArchive("token-1")).status).toBe(404);
  });

  it("does not let another project's key delete it", async () => {
    state.apiKey = projectKey("project-2");
    expect((await deleteJob(new Request("http://test"), params)).status).toBe(404);
    expect(state.deleted).toBe(false);
  });
});
