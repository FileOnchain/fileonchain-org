import { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

/** Every query the overview runs, with its WHERE clause rendered to SQL. */
const queries = vi.hoisted(
  () => [] as Array<{ table: unknown; where: SQL | null }>,
);

vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/db/schema");
  const rows = new Map<unknown, unknown[]>([
    [
      schema.webhookEndpoints,
      ["new", "old"].map((id) => ({
        id,
        url: `https://example.com/${id}`,
        description: "",
        secretPreview: "x",
        disabledAt: null,
        createdAt: new Date(0),
      })),
    ],
    [
      schema.webhookSubscriptions,
      [{ endpointId: "old", eventType: "anchor.completed" }],
    ],
    [schema.webhookDeliveries, []],
  ]);
  const select = () => ({
    from: (table: unknown) => {
      const query = { table, where: null as SQL | null };
      queries.push(query);
      const chain = {
        innerJoin: () => chain,
        where: (where: SQL) => ((query.where = where), chain),
        orderBy: () => chain,
        limit: () => chain,
        then: (resolve: (value: unknown) => void) => resolve(rows.get(table)),
      };
      return chain;
    },
  });
  return { ...schema, db: { select } };
});
vi.mock("@/lib/server/activity", () => ({ logActivity: vi.fn() }));
vi.mock("@/lib/server/webhooks", () => ({ mintWebhookSecret: vi.fn() }));

const { getWebhookOverview } = await import("@/lib/server/webhook-endpoints");

describe("getWebhookOverview", () => {
  it("filters every query on the org, never on one endpoint", async () => {
    const { endpoints } = await getWebhookOverview("org-1");

    expect(queries).toHaveLength(3);
    for (const { where } of queries) {
      const { sql, params } = new PgDialect().sqlToQuery(where!);
      expect(sql).toBe('"webhook_endpoint"."org_id" = $1');
      expect(params).toEqual(["org-1"]);
    }
    expect(endpoints.map((e) => e.events)).toEqual([[], ["anchor.completed"]]);
  });
});
