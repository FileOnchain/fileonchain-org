import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * API keys and project roles must not outlive the membership they come from:
 * the organization's for all of them, the project's for project keys. The
 * services run as is on Drizzle's Neon driver; only the connection is
 * replaced, by one that records each statement and replays queued rows.
 */

type Statement = { text: string; params: unknown[] };

const connection = vi.hoisted(() => ({
  statements: [] as Statement[],
  /** Rows for the next SELECTs, in order, as positional column arrays. */
  selects: [] as unknown[][][],
}));

vi.mock("@/lib/db", async () => {
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const schema = await import("@/lib/db/schema");
  const client = {
    query: async (query: string | { text: string }, params: unknown[] = []) => {
      const text = typeof query === "string" ? query : query.text;
      connection.statements.push({ text, params });
      const rows = text.startsWith("select")
        ? (connection.selects.shift() ?? [])
        : [];
      return { rows };
    },
  };
  return { ...schema, db: drizzle(client as never, { schema }) };
});
vi.mock("@/lib/server/rate-limit", () => ({
  clientIp: () => "127.0.0.1",
  endpointKey: () => "GET /api/v1/evidence",
  enforceIpRateLimit: vi.fn(),
  enforceApiKeyRateLimit: vi.fn(),
}));

import { getTableColumns } from "drizzle-orm";
import { apiKeys } from "@/lib/db";
import { authenticateApiKey, createApiKey } from "@/lib/server/api-keys";
import { removeOrganizationMember } from "@/lib/server/organizations";
import { removeProjectMember, requireProjectRole } from "@/lib/server/projects";

beforeEach(() => {
  connection.statements.length = 0;
  connection.selects.length = 0;
});

const writes = () =>
  connection.statements.filter(({ text }) => !text.startsWith("select"));

describe("removeOrganizationMember", () => {
  it.each([
    ["an owner removes a member", "olivia", "owner"],
    ["a member leaves", "mia", "member"],
  ])("ends the member's keys and project roles when %s", async (_, actor, actorRole) => {
    connection.selects.push([[actorRole]], [["member"]], [["olivia"]], []);
    await removeOrganizationMember(actor, "org-1", "mia");

    const [begin, removal, revocation, roles, commit] = writes();
    expect(writes()).toHaveLength(5);
    expect(begin.text).toMatch(/^begin/);
    expect(removal.text).toMatch(/^delete from "organization_member"/);
    expect(removal.params).toEqual(["org-1", "mia"]);
    expect(revocation.text).toBe(
      'update "api_key" set "revoked_at" = $1 where ("api_key"."org_id" = $2 and "api_key"."user_id" = $3 and "api_key"."revoked_at" is null)',
    );
    expect(revocation.params.slice(1)).toEqual(["org-1", "mia"]);
    expect(roles.text).toBe(
      'delete from "project_member" where ("project_member"."user_id" = $1 and "project_member"."project_id" in (select "id" from "project" where "project"."org_id" = $2))',
    );
    expect(roles.params).toEqual(["mia", "org-1"]);
    expect(commit.text).toBe("commit");
  });

  it("makes the owner lead of the projects left without one", async () => {
    connection.selects.push(
      [["admin"]],
      [["member"]],
      [["olivia"]],
      [["project-1"], ["project-2"]],
    );
    await removeOrganizationMember("adam", "org-1", "mia");

    const handover = writes().at(-2);
    expect(handover?.text).toMatch(
      /^insert into "project_member" .* on conflict \("project_id","user_id"\) do update set "role" = \$\d+$/,
    );
    expect(handover?.params).toEqual([
      ...["project-1", "olivia", "lead"],
      ...["project-2", "olivia", "lead"],
      "lead",
    ]);
    expect(writes().at(-1)?.text).toBe("commit");
  });

  it("writes nothing when the removal is refused", async () => {
    connection.selects.push([["member"]], [["member"]]);
    await expect(
      removeOrganizationMember("leo", "org-1", "mia"),
    ).rejects.toMatchObject({ status: 403 });
    expect(writes()).toEqual([]);
  });
});

describe("removeProjectMember", () => {
  it("revokes the person's keys for that project only", async () => {
    connection.selects.push([["lead"]], [["contributor"]]);
    await removeProjectMember("lena", "project-1", "mia");

    const [begin, removal, revocation, commit] = writes();
    expect(writes()).toHaveLength(4);
    expect(begin.text).toMatch(/^begin/);
    expect(removal.text).toMatch(/^delete from "project_member"/);
    expect(removal.params).toEqual(["project-1", "mia"]);
    expect(revocation.text).toBe(
      'update "api_key" set "revoked_at" = $1 where ("api_key"."project_id" = $2 and "api_key"."user_id" = $3 and "api_key"."revoked_at" is null)',
    );
    expect(revocation.params.slice(1)).toEqual(["project-1", "mia"]);
    expect(commit.text).toBe("commit");
  });

  it("writes nothing when the actor is not a lead", async () => {
    connection.selects.push([["contributor"]]);
    await expect(
      removeProjectMember("leo", "project-1", "mia"),
    ).rejects.toMatchObject({ status: 403 });
    expect(writes()).toEqual([]);
  });
});

describe("requireProjectRole", () => {
  it("counts a project role only with membership of the parent org", async () => {
    await expect(requireProjectRole("mia", "project-1")).rejects.toMatchObject({
      status: 404,
    });
    expect(connection.statements[0].text).toContain(
      'inner join "organization_member" on ("organization_member"."org_id" = "project"."org_id" and "organization_member"."user_id" = "project_member"."user_id")',
    );
  });
});

describe("createApiKey", () => {
  it("refuses a project that is not the user's in the named org", async () => {
    connection.selects.push([["member"]], []);
    await expect(
      createApiKey({
        userId: "mia",
        name: "ci",
        orgId: "org-1",
        projectId: "project-of-org-2",
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(connection.statements[1].text).toContain('"project"."org_id" = $1');
    expect(connection.statements[1].params.slice(0, 3)).toEqual([
      "org-1",
      "project-of-org-2",
      "mia",
    ]);
    expect(writes()).toEqual([]);
  });
});

describe("authenticateApiKey", () => {
  const authenticate = (
    key: { orgId: string | null; scope: string; projectId?: string },
    memberId: string | null,
    projectMemberId: string | null = null,
  ) => {
    const row: Record<string, unknown> = { id: "key-1", userId: "mia", ...key };
    connection.selects.push([
      [
        ...Object.keys(getTableColumns(apiKeys)).map((name) => row[name] ?? null),
        memberId,
        projectMemberId,
      ],
    ]);
    return authenticateApiKey(
      new Request("http://localhost/api/v1/evidence", {
        headers: { authorization: "Bearer fok_secret" },
      }),
    );
  };

  it.each(["org", "project"])(
    "refuses an unrevoked %s key once its owner is no longer a member",
    async (scope) => {
      expect(await authenticate({ orgId: "org-1", scope }, null)).toBeNull();
      // Only the lookup ran: a refused key is not marked as used.
      expect(connection.statements).toHaveLength(1);
    },
  );

  it("refuses a project key once its owner is off the project", async () => {
    const key = { orgId: "org-1", projectId: "project-1", scope: "project" };
    expect(await authenticate(key, "mia", null)).toBeNull();
    expect(connection.statements).toHaveLength(1);
    expect(connection.statements[0].text).toContain(
      'left join "project" on ("project"."id" = "api_key"."project_id" and "project"."org_id" = "api_key"."org_id") left join "project_member" on ("project_member"."project_id" = "project"."id" and "project_member"."user_id" = "api_key"."user_id")',
    );
    expect(await authenticate(key, "mia", "mia")).toMatchObject(key);
  });

  it("looks the membership up for the key's own organization and owner", async () => {
    const key = await authenticate({ orgId: "org-1", scope: "org" }, "mia");
    expect(key).toMatchObject({ id: "key-1", userId: "mia", orgId: "org-1" });
    expect(connection.statements[0].text).toContain(
      'left join "organization_member" on ("organization_member"."org_id" = "api_key"."org_id" and "organization_member"."user_id" = "api_key"."user_id")',
    );
  });

  it("keeps personal keys working without any membership", async () => {
    const key = await authenticate({ orgId: null, scope: "personal" }, null);
    expect(key).toMatchObject({ id: "key-1", scope: "personal" });
  });
});
