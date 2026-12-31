import { createServer, type IncomingHttpHeaders, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A webhook URL is chosen by a customer and called by our server. These
 * tests pin where it may point: the shared rule for saving it, and the
 * check on every connection. Deliveries run over real sockets to a local
 * receiver, which only `next dev` may reach; DNS answers are made up.
 */

const dns = vi.hoisted(() => ({
  answers: {} as Record<string, string[]>,
  asked: [] as string[],
}));

vi.mock("node:dns", async (original) => {
  const actual = await original<typeof import("node:dns")>();
  const lookup = (
    hostname: string,
    _options: unknown,
    callback: (error: Error | null, addresses: { address: string; family: number }[]) => void,
  ) => {
    dns.asked.push(hostname);
    const found = dns.answers[hostname];
    if (!found) return callback(new Error(`getaddrinfo ENOTFOUND ${hostname}`), []);
    callback(null, found.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));
  };
  return { ...actual, default: { ...actual, lookup }, lookup };
});

import { HttpError } from "@/lib/server/http-error";
import { lookupPublic } from "@/lib/server/public-address";
import { postWebhook, requireWebhookUrl } from "@/lib/server/webhook-request";

const NOT_PUBLIC = "endpoint host does not resolve to a public address";

let servers: Server[] = [];
const listen = async (handler: RequestListener): Promise<string> => {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

beforeEach(() => {
  dns.answers = {};
  dns.asked = [];
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    servers.map((server) => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    }),
  );
  servers = [];
});

const LOOPBACK = ["http://localhost:4000/hook", "http://127.0.0.1/hook", "http://[::1]:4000/hook"];

describe("requireWebhookUrl", () => {
  it.each(["https://example.com/hook", "https://example.com:8443/hook?a=1", "https://8.8.8.8/hook"])(
    "accepts %s",
    (url) => {
      expect(requireWebhookUrl(url)).toBe(url);
    },
  );

  it.each([
    "http://example.com/hook",
    "ftp://example.com/hook",
    "https://user:pass@example.com/hook",
    "https://169.254.169.254/latest/meta-data",
    "https://10.0.0.5/hook",
    "https://2130706433/hook", // 127.0.0.1 as one number
    "https://[::ffff:127.0.0.1]/hook",
    "https://localhost/hook",
    "https://localhost./hook",
    "https://db.internal/hook",
    "not a url",
    "",
    null,
    42,
    ...LOOPBACK,
  ])("refuses %s", (url) => {
    expect(() => requireWebhookUrl(url)).toThrow(HttpError);
  });

  it("accepts a receiver on the same machine under next dev only", () => {
    vi.stubEnv("NODE_ENV", "development");
    for (const url of LOOPBACK) expect(requireWebhookUrl(url)).toBe(url);
    expect(() => requireWebhookUrl("http://10.0.0.5/hook")).toThrow(HttpError);
    expect(() => requireWebhookUrl("http://example.com/hook")).toThrow(HttpError);
  });
});

describe("lookupPublic", () => {
  const resolve = (hostname: string, all: boolean) =>
    new Promise((done, fail) =>
      lookupPublic(hostname, { all }, (error, address, family) =>
        error ? fail(error) : done(all ? address : { address, family }),
      ),
    );

  it("hands the checked addresses to the socket, in both forms Node asks for", async () => {
    dns.answers["hook.example"] = ["8.8.8.8", "2001:4860:4860::8888"];
    expect(await resolve("hook.example", true)).toEqual([
      { address: "8.8.8.8", family: 4 },
      { address: "2001:4860:4860::8888", family: 6 },
    ]);
    expect(await resolve("hook.example", false)).toEqual({ address: "8.8.8.8", family: 4 });
  });

  it("refuses a name with any private address, and an unknown name, with one message", async () => {
    dns.answers["mixed.example"] = ["8.8.8.8", "10.0.0.5"];
    await expect(resolve("mixed.example", true)).rejects.toThrow(NOT_PUBLIC);
    await expect(resolve("unknown.example", true)).rejects.toThrow(NOT_PUBLIC);
  });
});

describe("postWebhook", () => {
  it.each(["https://169.254.169.254/latest/meta-data", "http://example.com/hook", ...LOOPBACK])(
    "does not call %s, even when it is already stored",
    async (url) => {
      await expect(postWebhook(url, {}, "{}")).rejects.toThrow("not an https:// URL on a public host");
      expect(dns.asked).toEqual([]);
    },
  );

  it("resolves the name once and does not connect to a private address", async () => {
    dns.answers["rebind.example"] = ["127.0.0.1"];
    await expect(postWebhook("https://rebind.example/hook", {}, "{}")).rejects.toThrow(NOT_PUBLIC);
    expect(dns.asked).toEqual(["rebind.example"]);
  });

  describe("with a local receiver", () => {
    beforeEach(() => vi.stubEnv("NODE_ENV", "development"));

    it("posts the headers and the body, and returns the answer", async () => {
      let seen: { method?: string; headers: IncomingHttpHeaders; body: string } | undefined;
      const origin = await listen(async (req, res) => {
        let body = "";
        for await (const chunk of req) body += chunk;
        seen = { method: req.method, headers: req.headers, body };
        res.writeHead(202).end("thanks");
      });
      const answer = await postWebhook(`${origin}/hook`, { "x-test": "1" }, '{"é":1}');
      expect(answer).toEqual({ status: 202, text: "thanks" });
      expect(seen).toMatchObject({
        method: "POST",
        headers: { "x-test": "1", "content-length": "8" },
        body: '{"é":1}',
      });
    });

    it.each([
      ["a private address", "http://169.254.169.254/latest/meta-data"],
      ["plain http", "http://example.com/hook"],
      ["another scheme", "file:///etc/passwd"],
    ])("does not follow a redirect to %s", async (_name, location) => {
      const origin = await listen((_req, res) => res.writeHead(307, { location }).end());
      await expect(postWebhook(origin, {}, "{}")).rejects.toThrow("redirect to a URL that is not https://");
    });

    it("does not follow a redirect to a name that resolves to a private address", async () => {
      dns.answers["rebind.example"] = ["10.0.0.5"];
      const origin = await listen((_req, res) =>
        res.writeHead(308, { location: "https://rebind.example/" }).end(),
      );
      await expect(postWebhook(origin, {}, "{}")).rejects.toThrow(NOT_PUBLIC);
    });

    it("sends the body again on 308, and reports a redirect that would drop it", async () => {
      const bodies: string[] = [];
      const origin = await listen(async (req, res) => {
        let body = "";
        for await (const chunk of req) body += chunk;
        bodies.push(`${req.method} ${req.url} ${body}`);
        if (req.url === "/old") res.writeHead(308, { location: "/new" }).end();
        else if (req.url === "/found") res.writeHead(302, { location: "/new" }).end();
        else res.end("ok");
      });
      expect((await postWebhook(`${origin}/old`, {}, "{}")).status).toBe(200);
      expect((await postWebhook(`${origin}/found`, {}, "{}")).status).toBe(302);
      expect(bodies).toEqual(["POST /old {}", "POST /new {}", "POST /found {}"]);
    });

    it("gives up on a redirect loop", async () => {
      const origin = await listen((_req, res) => res.writeHead(307, { location: "/" }).end());
      await expect(postWebhook(origin, {}, "{}")).rejects.toThrow("too many redirects");
    });

    it("keeps only the start of a long answer", async () => {
      const origin = await listen((_req, res) => res.writeHead(500).end("x".repeat(500_000)));
      const { status, text } = await postWebhook(origin, {}, "{}");
      expect(status).toBe(500);
      expect(text).toHaveLength(1_024);
    });
  });
});
