/**
 * `/openapi.json` against the route handlers it describes. The route files
 * are read as text: a new route, method, query parameter, header, or status
 * code fails here until `src/lib/openapi.ts` describes it. Response body
 * fields are only checked for anchor jobs, so update those by hand.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildLlmsTxt } from "@/lib/llms";
import { buildOpenApiDocument, OPENAPI_PATH, UNPUBLISHED_OPERATIONS } from "@/lib/openapi";
import { parseAnchorPayload, serializeJob } from "@/lib/server/anchor-service";
import { siteConfig } from "@/lib/site";

const API_DIR = path.resolve(__dirname, "../src/app/api/v1");

interface Handler {
  method: string;
  /** Source of this handler only. */
  source: string;
}

interface RouteFile {
  path: string;
  /** Whole file, including helpers shared by its handlers. */
  source: string;
  handlers: Handler[];
}

const HANDLER = /^export (?:async )?(?:function|const) (GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\b/gm;

const routeFiles: RouteFile[] = (readdirSync(API_DIR, { recursive: true }) as string[])
  .filter((file) => path.basename(file) === "route.ts")
  .map((file) => {
    const source = readFileSync(path.join(API_DIR, file), "utf8");
    const starts = [...source.matchAll(HANDLER)];
    const folder = path.dirname(file).split(path.sep).join("/");
    return {
      path: `/api/v1/${folder.replace(/\[(\w+)\]/g, "{$1}")}`,
      source,
      handlers: starts.map((match, i) => ({
        method: match[1],
        source: source.slice(match.index, starts[i + 1]?.index),
      })),
    };
  });

/* eslint-disable @typescript-eslint/no-explicit-any -- walking a JSON document */
const spec = buildOpenApiDocument() as any;
const operationsOf = (routePath: string): any[] => Object.values(spec.paths[routePath] ?? {});
const operation = (routePath: string, method: string): any => spec.paths[routePath]?.[method.toLowerCase()];

const published = routeFiles.flatMap((route) =>
  route.handlers
    .filter((handler) => !UNPUBLISHED_OPERATIONS.has(`${handler.method} ${route.path}`))
    .map((handler) => ({ ...handler, path: route.path, name: `${handler.method} ${route.path}` })),
);

const captures = (source: string, pattern: RegExp): string[] => [...source.matchAll(pattern)].map((m) => m[1]);
const sorted = (values: Iterable<string>): string[] => [...new Set(values)].sort();
const parametersIn = (routePath: string, location: string): string[] =>
  sorted(
    operationsOf(routePath)
      .flatMap((op) => op.parameters ?? [])
      .filter((p) => p.in === location)
      .map((p) => p.name),
  );

describe("openapi.json matches the /api/v1 route files", () => {
  it("describes exactly the handlers that exist", () => {
    const described = Object.entries(spec.paths).flatMap(([routePath, item]) =>
      Object.keys(item as object).map((method) => `${method.toUpperCase()} ${routePath}`),
    );
    expect(sorted(described)).toEqual(sorted(published.map((h) => h.name)));
  });

  it("only withholds handlers that exist", () => {
    const existing = routeFiles.flatMap((r) => r.handlers.map((h) => `${h.method} ${r.path}`));
    for (const name of UNPUBLISHED_OPERATIONS) expect(existing).toContain(name);
  });

  it.each(routeFiles)("$path declares the parameters its file reads", (route) => {
    expect(parametersIn(route.path, "query")).toEqual(
      sorted(captures(route.source, /searchParams\.get\("([^"]+)"\)/g)),
    );
    expect(parametersIn(route.path, "header")).toEqual(
      sorted(captures(route.source, /headers\.get\("(x-[^"]+)"\)/g)),
    );
    for (const op of operationsOf(route.path)) {
      const names = (op.parameters ?? []).filter((p: any) => p.in === "path").map((p: any) => p.name);
      expect(sorted(names)).toEqual(sorted(captures(route.path, /\{(\w+)\}/g)));
    }
  });

  it.each(published)("$name declares its status codes and authentication", (handler) => {
    const op = operation(handler.path, handler.method);
    const statuses = [
      ...captures(handler.source, /status: (\d{3})/g),
      ...captures(handler.source, /HttpError\(\s*(\d{3})/g),
    ];
    // The feature-flag short circuit, and the guards that throw from a service.
    if (/isCloud\w+Enabled\(\)/.test(handler.source)) statuses.push("503");
    if (/(requireOrgApiKey|orgWideKeyRequired)\(/.test(handler.source)) statuses.push("403");
    if (/requireOrgRole\(/.test(handler.source)) statuses.push("403", "404");
    expect(Object.keys(op.responses)).toEqual(expect.arrayContaining(sorted(statuses)));

    const schemes: string[] = [];
    if (handler.source.includes("authenticateApiKey(")) {
      schemes.push("apiKey");
      expect(op.responses).toHaveProperty("429");
    }
    if (handler.source.includes("requireUser(")) schemes.push("sessionCookie");
    expect(sorted(op.security.flatMap(Object.keys))).toEqual(sorted(schemes));
    if (schemes.length) expect(op.responses).toHaveProperty("401");
  });
});

describe("openapi.json anchor shapes match the service", () => {
  const request = spec.components.schemas.AnchorRequest;
  const valid = {
    cid: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
    fileName: "data.bin",
    fileSizeBytes: 150_000,
    chunkCount: 3,
    chainIds: [request.properties.chainIds.items.enum[0]],
    paymentMethod: "credits",
  };

  it("requires what the parser requires", () => {
    expect(sorted(request.required)).toEqual(sorted(Object.keys(valid)));
    expect(() => parseAnchorPayload(valid)).not.toThrow();
    for (const field of request.required) {
      expect(() => parseAnchorPayload({ ...valid, [field]: undefined }), field).toThrow();
    }
  });

  it("allows what the parser allows", () => {
    expect(() => parseAnchorPayload({ ...valid, chainIds: request.properties.chainIds.items.enum })).not.toThrow();
    const { maximum } = request.properties.chunkCount;
    expect(() => parseAnchorPayload({ ...valid, chunkCount: maximum })).not.toThrow();
    expect(() => parseAnchorPayload({ ...valid, chunkCount: maximum + 1 })).toThrow();
    const parsed = parseAnchorPayload({ ...valid, paymentMethod: "byok", byokKeyId: "k", platformId: "7" });
    expect(sorted(Object.keys(parsed))).toEqual(sorted(Object.keys(request.properties)));
  });

  it("lists the job fields the API returns", () => {
    const now = new Date();
    const job = serializeJob({ costMicroUsdc: 0n, createdAt: now, completedAt: now } as never);
    expect(sorted(Object.keys(job))).toEqual(sorted(Object.keys(spec.components.schemas.AnchorJob.properties)));
  });
});

describe("openapi.json is well formed and linked", () => {
  it("resolves every $ref and gives each operation its own id", () => {
    const refs = captures(JSON.stringify(spec), /"\$ref":"#\/components\/schemas\/([^"]+)"/g);
    for (const name of refs) expect(spec.components.schemas).toHaveProperty([name]);
    const ids = Object.keys(spec.paths).flatMap((p) => operationsOf(p).map((op) => op.operationId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is linked from llms.txt and /docs", async () => {
    expect(await buildLlmsTxt()).toContain(`${siteConfig.url}${OPENAPI_PATH}`);
    const docs = readFileSync(path.resolve(__dirname, "../src/app/docs/page.tsx"), "utf8");
    expect(docs).toContain("href={OPENAPI_PATH}");
  });
});
