import { buildOpenApiDocument } from "@/lib/openapi";

export const dynamic = "force-static";

/** `GET /openapi.json` — the machine-readable description of `/api/v1/*`. */
export function GET() {
  // Public and read-only, so browser-based API tools on other origins may load it.
  return Response.json(buildOpenApiDocument(), {
    headers: { "Access-Control-Allow-Origin": "*" },
  });
}
