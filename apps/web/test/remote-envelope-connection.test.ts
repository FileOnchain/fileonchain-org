import { createServer, type RequestListener, type RequestOptions, type Server } from "node:http";
import type { AddressInfo, LookupFunction } from "node:net";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The transport behind the badge and the share card: the socket may only
 * connect to addresses that were checked. DNS answers are made up. A name
 * that passes the check is recorded, and its socket is then pointed at a
 * local server, so everything after the check runs for real.
 */

const net = vi.hoisted(() => ({
  /** Successive answers per name; the last one repeats. */
  answers: {} as Record<string, string[][]>,
  asked: [] as string[],
  /** Addresses handed to a socket after the check. */
  connected: [] as string[],
  port: 0,
}));

vi.mock("node:dns", async (original) => {
  const actual = await original<typeof import("node:dns")>();
  const lookup = (
    hostname: string,
    _options: unknown,
    callback: (error: Error | null, addresses: { address: string; family: number }[]) => void,
  ) => {
    net.asked.push(hostname);
    const queue = net.answers[hostname];
    const found = queue && queue.length > 1 ? queue.shift() : queue?.[0];
    if (!found) return callback(new Error(`getaddrinfo ENOTFOUND ${hostname}`), []);
    callback(null, found.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));
  };
  return { ...actual, default: { ...actual, lookup }, lookup };
});

vi.mock("node:http", async (original) => {
  const actual = await original<typeof import("node:http")>();
  const request = (url: URL, options: RequestOptions, callback: Parameters<typeof actual.request>[2]) => {
    const checked = options.lookup as LookupFunction;
    const lookup: LookupFunction = (hostname, lookupOptions, done) =>
      checked(hostname, { ...lookupOptions, all: true }, (error, addresses) => {
        if (error) return done(error, "", 0);
        net.connected.push(...(addresses as { address: string }[]).map((a) => a.address));
        if (lookupOptions.all) done(null, [{ address: "127.0.0.1", family: 4 }]);
        else done(null, "127.0.0.1", 4);
      });
    return actual.request(url, { ...options, port: net.port, lookup }, callback);
  };
  return { ...actual, default: { ...actual, request }, request };
});

import { MAX_ENVELOPE_BYTES, RemoteEnvelopeError, fetchRemoteEnvelope } from "@/lib/server/remote-envelope";

const URL_A = new URL("http://a.example/evidence.json");

let server: Server | undefined;
let requests: string[] = [];
const serve = async (handler: RequestListener): Promise<void> => {
  const created = createServer((req, res) => {
    requests.push(`${req.headers.host}${req.url}`);
    handler(req, res);
  });
  server = created;
  await new Promise<void>((resolve) => created.listen(0, "127.0.0.1", resolve));
  net.port = (created.address() as AddressInfo).port;
};

const expectUnreachable = async (promise: Promise<unknown>, message: string) => {
  const error = await promise.then(
    () => null,
    (err: unknown) => err,
  );
  expect(error).toBeInstanceOf(RemoteEnvelopeError);
  expect(error).toMatchObject({ badge: "unreachable", message });
};

beforeEach(() => {
  net.answers = { "a.example": [["8.8.8.8"]] };
  net.asked = [];
  net.connected = [];
  net.port = 0;
  requests = [];
});
afterEach(async () => {
  const running = server;
  server = undefined;
  if (!running) return;
  running.closeAllConnections();
  await new Promise((resolve) => running.close(resolve));
});

describe("fetchRemoteEnvelope over a socket", () => {
  it("connects to the checked address, resolving the name once", async () => {
    // A second lookup would get the private answer.
    net.answers["a.example"] = [["8.8.8.8"], ["127.0.0.1"]];
    await serve((_req, res) => res.end('{"é":1}'));
    expect(await fetchRemoteEnvelope(URL_A)).toBe('{"é":1}');
    expect(net.asked).toEqual(["a.example"]);
    expect(net.connected).toEqual(["8.8.8.8"]);
  });

  it.each([[["127.0.0.1"]], [["8.8.8.8", "10.0.0.5"]], [["fd12::1"]]])(
    "does not connect when the name resolves to %j",
    async (addresses) => {
      net.answers["a.example"] = [addresses];
      await serve((_req, res) => res.end("secret"));
      await expectUnreachable(fetchRemoteEnvelope(URL_A), "fetch failed");
      expect(requests).toEqual([]);
    },
  );

  it("checks https the same way", async () => {
    net.answers["a.example"] = [["127.0.0.1"]];
    await expectUnreachable(fetchRemoteEnvelope(new URL("https://a.example/")), "fetch failed");
    expect(net.asked).toEqual(["a.example"]);
  });

  it("follows a redirect to a public name, and not to a private one", async () => {
    net.answers["b.example"] = [["1.1.1.1"]];
    net.answers["private.example"] = [["10.0.0.5"]];
    await serve((req, res) => {
      if (req.url === "/ok") res.writeHead(302, { location: "http://b.example/e.json" }).end();
      else if (req.url === "/bad") res.writeHead(302, { location: "http://private.example/" }).end();
      else res.end("{}");
    });
    expect(await fetchRemoteEnvelope(new URL("/ok", URL_A))).toBe("{}");
    await expectUnreachable(fetchRemoteEnvelope(new URL("/bad", URL_A)), "fetch failed");
    expect(net.connected).toEqual(["8.8.8.8", "1.1.1.1", "8.8.8.8"]);
    expect(requests).toHaveLength(3);
  });

  it.each([
    ["gzip", gzipSync],
    ["br", brotliCompressSync],
    ["deflate", deflateSync],
  ])("undoes %s", async (encoding, compress) => {
    await serve((_req, res) => res.writeHead(200, { "content-encoding": encoding }).end(compress("{}")));
    expect(await fetchRemoteEnvelope(URL_A)).toBe("{}");
  });

  it("caps the size after decompression, and stops reading an endless body", async () => {
    await serve((req, res) => {
      if (req.url === "/bomb") {
        res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync(Buffer.alloc(MAX_ENVELOPE_BYTES * 20)));
        return;
      }
      const more = () => {
        while (!res.destroyed && res.write("x".repeat(65_536)));
      };
      res.on("drain", more);
      more();
    });
    await expectUnreachable(fetchRemoteEnvelope(new URL("/bomb", URL_A)), "envelope too large");
    await expectUnreachable(fetchRemoteEnvelope(new URL("/endless", URL_A)), "envelope too large");
  });

  it("reports an error status, a broken body, and corrupt compression as unreachable", async () => {
    await serve((req, res) => {
      if (req.url === "/missing") res.writeHead(404).end("no");
      else if (req.url === "/broken") {
        res.writeHead(200, { "content-length": "100" });
        res.write("{", () => res.destroy());
      } else res.writeHead(200, { "content-encoding": "gzip" }).end("not gzip");
    });
    await expectUnreachable(fetchRemoteEnvelope(new URL("/missing", URL_A)), "HTTP 404");
    await expectUnreachable(fetchRemoteEnvelope(new URL("/broken", URL_A)), "fetch failed");
    await expectUnreachable(fetchRemoteEnvelope(new URL("/corrupt", URL_A)), "fetch failed");
  });
});
