import "server-only";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { pipeline, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { parseEnvelope, type EvidenceEnvelope } from "@fileonchain/sdk/protocol";
import type { VerificationReport } from "@fileonchain/verify";
import { isForbiddenHostname, lookupPublic } from "@/lib/server/public-address";
import { decodeEnvelopeParam, parseRemoteEnvelopeUrl } from "@/lib/verify/samples";
import { summarizeReport, type ReportSummary } from "@/lib/verify/summary";
import type { BadgeStatus } from "@/lib/verify/badge";

/**
 * Server-side loading + verification of an envelope named by URL — the
 * engine behind `GET /api/badge` and `GET /api/og/verify`, which have
 * to produce an image without a browser in the loop.
 *
 * Two inputs, mirroring `/verify`'s own link parameters:
 *  - `url=<https://…>`  the server fetches the envelope JSON;
 *  - `envelope=<b64url>` the envelope rides inline (small ones only).
 *
 * Fetching arbitrary URLs from the server is a server-side request
 * forgery surface, so the fetch is fenced: http(s) only, every hop of a
 * redirect chain is rejected unless every address its host resolves to is
 * publicly routable, the socket connects to those same addresses, and
 * responses are capped in size and time.
 * The verifier runs offline (structural receipt checks) — the badge and
 * card say what the local verifier says, and nothing more.
 */

export const MAX_ENVELOPE_BYTES = 1_048_576; // 1 MiB — envelopes are hash-only, this is generous.
export const FETCH_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 5;

/* ------------------------------------------------------------------ */
/* Fetch                                                               */
/* ------------------------------------------------------------------ */

export class RemoteEnvelopeError extends Error {
  constructor(
    /** Which non-result badge to show. */
    public readonly badge: Extract<BadgeStatus, "unknown" | "unreachable">,
    message: string,
  ) {
    super(message);
    this.name = "RemoteEnvelopeError";
  }
}

/** Read a body up to `MAX_ENVELOPE_BYTES`; throws when the cap is exceeded. */
const readCapped = async (res: Response): Promise<string> => {
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (declared > MAX_ENVELOPE_BYTES) throw new RemoteEnvelopeError("unreachable", "envelope too large");
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_ENVELOPE_BYTES) {
      await reader.cancel();
      throw new RemoteEnvelopeError("unreachable", "envelope too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
};

const send = (url: URL, headers: Record<string, string>, signal: AbortSignal): Promise<IncomingMessage> =>
  new Promise((resolve, reject) => {
    const request = url.protocol === "https:" ? httpsRequest : httpRequest;
    // A fresh connection each time: a pooled one could have been opened by
    // code that does not check addresses.
    const req = request(url, { headers, signal, agent: false, lookup: lookupPublic }, resolve);
    req.on("error", reject);
    req.end();
  });

/** The body with its content encoding undone, as `fetch` would do. Static
 *  hosts serve files stored compressed whether or not we ask for it. */
const decoded = (res: IncomingMessage): Readable => {
  const encoding = res.headers["content-encoding"]?.trim().toLowerCase();
  const decoder =
    encoding === "gzip" || encoding === "x-gzip"
      ? createGunzip()
      : encoding === "br"
        ? createBrotliDecompress()
        : encoding === "deflate"
          ? createInflate()
          : null;
  // A failure on either side ends the returned stream, where it is read.
  return decoder ? pipeline(res, decoder, () => {}) : res;
};

/**
 * The part of `fetch` this module needs, over sockets that only connect to
 * public addresses. Redirects are returned, not followed. Reading stops
 * just past `MAX_ENVELOPE_BYTES`, which is enough for `readCapped` to
 * refuse the body.
 */
const fetchPublic = async (
  url: URL,
  { headers, signal }: { headers: Record<string, string>; signal: AbortSignal },
): Promise<Response> => {
  const res = await send(url, headers, signal);
  const status = res.statusCode ?? 0;
  if (status < 200 || status > 299) {
    res.destroy();
    const { location } = res.headers;
    return new Response(null, { status, headers: location ? { location } : {} });
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of decoded(res) as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    total += chunk.length;
    if (total > MAX_ENVELOPE_BYTES) break; // leaving the loop closes the socket
  }
  return new Response(total > 0 ? Buffer.concat(chunks) : null, { status });
};

/** What `fetchRemoteEnvelope` asks of its transport; tests pass their own. */
type FetchImpl = typeof fetchPublic;

/**
 * Fetch envelope JSON from a public http(s) URL, following at most five
 * redirects and vetting each hop. Returns the body text.
 */
export const fetchRemoteEnvelope = async (
  input: URL,
  fetchImpl: FetchImpl = fetchPublic,
): Promise<string> => {
  let current = input;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (current.protocol !== "https:" && current.protocol !== "http:") {
      throw new RemoteEnvelopeError("unreachable", "only http(s) URLs are fetched");
    }
    if (current.username || current.password) {
      throw new RemoteEnvelopeError("unreachable", "URLs with credentials are not fetched");
    }
    if (isForbiddenHostname(current.hostname)) {
      throw new RemoteEnvelopeError("unreachable", "host is not public");
    }
    let res: Response;
    try {
      res = await fetchImpl(current, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          accept: "application/json, text/plain;q=0.9, */*;q=0.1",
          "user-agent": "FileOnChain", // some hosts refuse a request without one
        },
      });
    } catch {
      throw new RemoteEnvelopeError("unreachable", "fetch failed");
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new RemoteEnvelopeError("unreachable", "redirect without location");
      current = new URL(location, current);
      continue;
    }
    if (!res.ok) throw new RemoteEnvelopeError("unreachable", `HTTP ${res.status}`);
    try {
      return await readCapped(res);
    } catch (err) {
      if (err instanceof RemoteEnvelopeError) throw err;
      throw new RemoteEnvelopeError("unreachable", "body is not UTF-8 text");
    }
  }
  throw new RemoteEnvelopeError("unreachable", "too many redirects");
};

/* ------------------------------------------------------------------ */
/* Input + verification                                                */
/* ------------------------------------------------------------------ */

export type EnvelopeInput = { kind: "url"; url: URL } | { kind: "inline"; json: string };

/**
 * Read `url=` / `envelope=` from a request's query. `envelope=` also
 * accepts an http(s) URL so `?envelope=<url>` works the way the issue
 * tracker spelt it. Throws `unknown` when neither is usable.
 */
export const resolveEnvelopeInput = (params: URLSearchParams): EnvelopeInput => {
  const url = params.get("url");
  const envelope = params.get("envelope");
  const remote = parseRemoteEnvelopeUrl(url ?? envelope ?? "");
  if (remote) return { kind: "url", url: remote };
  if (envelope) {
    try {
      return { kind: "inline", json: decodeEnvelopeParam(envelope) };
    } catch {
      throw new RemoteEnvelopeError("unknown", "envelope parameter is not base64url JSON");
    }
  }
  throw new RemoteEnvelopeError("unknown", "missing url or envelope parameter");
};

export interface RemoteVerification {
  input: EnvelopeInput;
  /** Parsed protocol envelope; null for a legacy-evidence-v1 package. */
  envelope: EvidenceEnvelope | null;
  report: VerificationReport;
  summary: ReportSummary;
}

/**
 * Load the envelope named by the query and run the offline verifier on
 * it. Throws `RemoteEnvelopeError` for anything that is not a verifier
 * result, so callers can render the matching non-result badge.
 */
export const verifyRemoteEnvelope = async (
  params: URLSearchParams,
  fetchImpl: FetchImpl = fetchPublic,
): Promise<RemoteVerification> => {
  const input = resolveEnvelopeInput(params);
  const json = input.kind === "url" ? await fetchRemoteEnvelope(input.url, fetchImpl) : input.json;
  const { verifyEvidenceJson } = await import("@fileonchain/verify");
  const report = await verifyEvidenceJson(json, { checkReceiptsOnline: false });
  const envelope = parseEnvelope(json);
  return { input, envelope, report, summary: summarizeReport(envelope, report) };
};
