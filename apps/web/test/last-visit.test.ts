import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A visit is written after the response, at most once an hour per user, and
 * never counts as a profile change. Runs on Drizzle's Neon driver with only
 * the connection replaced.
 */

const mocks = vi.hoisted(() => ({
  statements: [] as { text: string; params: unknown[] }[],
  pending: [] as (() => Promise<void>)[],
  failing: false,
}));

vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => mocks.pending.push(task),
}));
vi.mock("@/lib/db", async () => {
  const { drizzle } = await import("drizzle-orm/neon-serverless");
  const schema = await import("@/lib/db/schema");
  const client = {
    query: async (query: { text: string }, params: unknown[] = []) => {
      if (mocks.failing) throw new Error("database unreachable");
      mocks.statements.push({ text: query.text, params });
      return { rows: [] };
    },
  };
  return { ...schema, db: drizzle(client as never, { schema }) };
});

const flush = async () => {
  for (const task of mocks.pending.splice(0)) await task();
};

let recordVisit: (userId: string) => void;

beforeEach(async () => {
  mocks.statements.length = 0;
  mocks.pending.length = 0;
  mocks.failing = false;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-02T10:00:00Z") });
  vi.resetModules();
  ({ recordVisit } = await import("@/lib/server/last-visit"));
  return () => vi.useRealTimers();
});

describe("recordVisit", () => {
  it("writes the visit after the response and keeps updated_at", async () => {
    recordVisit("mia");
    expect(mocks.statements).toHaveLength(0);
    await flush();
    expect(mocks.statements).toHaveLength(1);
    const { text, params } = mocks.statements[0];
    expect(text).toContain('"updated_at" = "user"."updated_at"');
    expect(params).toEqual([
      "2027-01-02T10:00:00.000Z",
      "mia",
      "2027-01-02T09:00:00.000Z",
    ]);
  });

  it("writes once an hour per user", async () => {
    recordVisit("mia");
    recordVisit("mia");
    recordVisit("olivia");
    await flush();
    expect(mocks.statements).toHaveLength(2);
    vi.setSystemTime(new Date("2027-01-02T11:00:00Z"));
    recordVisit("mia");
    await flush();
    expect(mocks.statements).toHaveLength(3);
  });

  it("survives a failed write and retries on the next read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.failing = true;
    recordVisit("mia");
    await flush();
    expect(log).toHaveBeenCalledOnce();
    mocks.failing = false;
    recordVisit("mia");
    await flush();
    expect(mocks.statements).toHaveLength(1);
    log.mockRestore();
  });
});
