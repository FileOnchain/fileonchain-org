import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * API keys must not outlive their owner's organization membership. The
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
import { authenticateApiKey } from "@/lib/server/api-keys";
import { removeOrganizationMember } from "@/lib/server/organizations";

beforeEach(() => {
  connection.statements.length = 0;
  connection.selects.length = 0;
});

describe("removeOrganizationMember", () => {
  const writes = () =>
    connection.statements.filter(({ text }) => !text.startsWith("select"));

  it.each([
    ["an owner removes a member", "olivia", "owner"],
    ["a member leaves", "mia", "member"],
  ])("revokes the member's keys when %s", async (_, actor, actorRole) => {
    connection.selects.push([[actorRole]], [["member"]]);
    await removeOrganizationMember(actor, "org-1", "mia");

    const [begin, removal, revocation, commit] = writes();
    expect(writes()).toHaveLength(4);
    expect(begin.text).toMatch(/^begin/);
    expect(removal.text).toMatch(/^delete from "organization_member"/);
    expect(removal.params).toEqual(["org-1", "mia"]);
    expect(revocation.text).toBe(
      'update "api_key" set "revoked_at" = $1 where ("api_key"."org_id" = $2 and "api_key"."user_id" = $3 and "api_key"."revoked_at" is null)',
    );
    expect(revocation.params.slice(1)).toEqual(["org-1", "mia"]);
    expect(commit.text).toBe("commit");
  });

  it("writes nothing when the removal is refused", async () => {
    connection.selects.push([["member"]], [["member"]]);
    await expect(
      removeOrganizationMember("leo", "org-1", "mia"),
    ).rejects.toMatchObject({ status: 403 });
    expect(writes()).toEqual([]);
  });
});

describe("authenticateApiKey", () => {
  const authenticate = (
    key: { orgId: string | null; scope: string },
    memberId: string | null,
  ) => {
    const row: Record<string, unknown> = { id: "key-1", userId: "mia", ...key };
    connection.selects.push([
      [
        ...Object.keys(getTableColumns(apiKeys)).map((name) => row[name] ?? null),
        memberId,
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
