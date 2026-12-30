import "server-only";
import { lookup } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { HttpError } from "@/lib/server/http-error";
import { isForbiddenHostname, isPublicAddress } from "@/lib/server/public-address";

/**
 * Where a webhook may point, and the request that delivers to it.
 *
 * The URL is chosen by a customer and called by our server, so it must
 * not reach anything the customer could not call themselves: internal
 * services, cloud metadata, the server itself. The rule is applied when
 * the URL is saved, again on every request, and on each redirect hop.
 *
 * Delivery uses `node:http(s)` instead of `fetch` because `fetch` offers
 * no hook on name resolution. Checking a name first and letting `fetch`
 * resolve it again would let a DNS answer change in between.
 */

const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;
/** The caller keeps 200 characters of an answer; there is no use in more. */
const MAX_ANSWER_BYTES = 1_024;

const NOT_PUBLIC = "endpoint host does not resolve to a public address";
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** `next dev` may deliver to a receiver on the same machine. Nothing else
 *  may, scripts run against a live database included. */
const isDevLoopback = (url: URL): boolean =>
  process.env.NODE_ENV === "development" && LOOPBACK_HOSTS.has(url.hostname);

/** The one rule for a webhook URL: https on a public host. Plain http
 *  would expose the signed payload. A hostname that resolves to a private
 *  address passes here and is refused at delivery, when it is resolved. */
export const isWebhookUrl = (url: URL): boolean => {
  if (url.username || url.password) return false;
  if (isDevLoopback(url)) return url.protocol === "https:" || url.protocol === "http:";
  return url.protocol === "https:" && !isForbiddenHostname(url.hostname);
};

/** Validate the `url` field of a create or update request. */
export const requireWebhookUrl = (input: unknown): string => {
  const url = typeof input === "string" && URL.canParse(input) ? new URL(input) : null;
  if (!url || !isWebhookUrl(url)) {
    throw new HttpError(400, "url must be an https:// URL on a public host", "bad_request");
  }
  return input as string;
};

/** Name resolution that fails unless every address is public. The socket
 *  connects to the addresses returned here, so they are the checked ones.
 *  One message for every failure: telling "unknown name" from "private
 *  address" apart would reveal which internal names exist. */
export const lookupPublic: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error || addresses.length === 0 || !addresses.every((a) => isPublicAddress(a.address))) {
      callback(new Error(NOT_PUBLIC), "", 0);
    } else if (options.all) {
      callback(null, addresses);
    } else {
      callback(null, addresses[0].address, addresses[0].family);
    }
  });
};

export interface WebhookAnswer {
  status: number;
  /** The start of the body, for the delivery log. */
  text: string;
}

/** The start of the body. A body that breaks off or stalls does not undo
 *  the status that came before it. */
const readStart = async (res: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of res as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      total += chunk.length;
      if (total >= MAX_ANSWER_BYTES) break; // leaving the loop closes the socket
    }
  } catch {
    // Keep what arrived.
  }
  return Buffer.concat(chunks).subarray(0, MAX_ANSWER_BYTES).toString("utf8");
};

const send = (
  url: URL,
  headers: Record<string, string>,
  body: string,
  signal: AbortSignal,
): Promise<IncomingMessage> =>
  new Promise((resolve, reject) => {
    const request = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = request(
      url,
      {
        method: "POST",
        headers,
        signal,
        // A fresh connection each time: a pooled one could have been
        // opened by code that does not check addresses.
        agent: false,
        lookup: isDevLoopback(url) ? undefined : lookupPublic,
      },
      resolve,
    );
    req.on("error", reject);
    req.end(body);
  });

/**
 * POST `body` to a webhook endpoint. Follows the redirects that keep the
 * method and the body (307, 308); any other redirect is returned like any
 * other answer. Throws when the endpoint may not or cannot be reached.
 */
export const postWebhook = async (
  endpoint: string,
  headers: Record<string, string>,
  body: string,
): Promise<WebhookAnswer> => {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(endpoint);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isWebhookUrl(url)) {
      throw new Error(
        hop === 0
          ? "endpoint URL is not an https:// URL on a public host"
          : "redirect to a URL that is not https:// on a public host",
      );
    }
    let res: IncomingMessage;
    try {
      res = await send(url, headers, body, signal);
    } catch (error) {
      if (signal.aborted) throw new Error(`no answer within ${TIMEOUT_MS / 1000} seconds`);
      // Node reports several failed addresses as one error without a message.
      if (error instanceof AggregateError) {
        throw new Error(`connection failed (${(error as NodeJS.ErrnoException).code ?? "no address answered"})`);
      }
      throw error;
    }
    const status = res.statusCode ?? 0;
    const { location } = res.headers;
    if ((status === 307 || status === 308) && location && URL.canParse(location, url)) {
      res.destroy();
      url = new URL(location, url);
      continue;
    }
    return { status, text: await readStart(res) };
  }
  throw new Error("too many redirects");
};
