/**
 * Every `/api/v1` handler that takes an API key must pass the 429 thrown by
 * `authenticateApiKey` on to the caller. Route files are discovered on disk,
 * so a new handler is covered without being listed here.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/server/http-error";

// The real `asRouteError` is under test; NextAuth itself does not load here.
vi.mock("next-auth", () => ({ default: () => ({}) }));
vi.mock("@/lib/auth/config", () => ({ authConfig: {} }));
vi.mock("@/lib/server/api-keys", () => ({
  authenticateApiKey: async () => {
    throw new HttpError(429, "Rate limit exceeded", "rate_limited");
  },
}));
vi.mock("@/lib/server/cloud-feature", async (importOriginal) =>
  Object.fromEntries(
    Object.entries(await importOriginal<object>()).map(([name, value]) => [
      name,
      typeof value === "function" ? () => true : value,
    ]),
  ),
);

const API_DIR = path.resolve(__dirname, "../src/app/api/v1");
const HANDLER = /^export (?:async )?(?:function|const) (GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\b/gm;

const handlers = (readdirSync(API_DIR, { recursive: true }) as string[])
  .filter((file) => path.basename(file) === "route.ts")
  .flatMap((file) => {
    const source = readFileSync(path.join(API_DIR, file), "utf8");
    const starts = [...source.matchAll(HANDLER)];
    return starts
      .map((match, i) => ({
        file,
        method: match[1],
        source: source.slice(match.index, starts[i + 1]?.index),
      }))
      .filter((handler) => handler.source.includes("authenticateApiKey("));
  });

describe("/api/v1 rate limit", () => {
  it("finds the handlers that take an API key", () => {
    expect(handlers.length).toBeGreaterThan(20);
  });

  it.each(handlers)("$method $file answers 429", async ({ file, method }) => {
    const route = await import(/* @vite-ignore */ path.join(API_DIR, file));
    const response: Response = await route[method](
      new Request("http://localhost/api/v1/x", { method }),
      { params: Promise.resolve({ id: "x", runId: "x" }) },
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "Rate limit exceeded", code: "rate_limited" });
  });
});
