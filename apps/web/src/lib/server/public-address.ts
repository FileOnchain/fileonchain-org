import "server-only";
import { isIP } from "node:net";

/**
 * Which addresses the server may connect to when somebody else chose the
 * URL. Shared by the envelope fetcher (`remote-envelope.ts`) and webhook
 * delivery (`webhook-request.ts`). A hostname check alone is not enough:
 * callers must also vet what the name resolves to, on every redirect hop.
 */

const parseV4 = (ip: string): number[] | null => {
  const parts = ip.split(".").map(Number);
  return parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
    ? parts
    : null;
};

/** Is an IPv4 address publicly routable (not loopback/private/link-local/etc.)? */
const isPublicV4 = (ip: string): boolean => {
  const p = parseV4(ip);
  if (!p) return false;
  const [a, b] = p;
  if (a === 0 || a === 10 || a === 127) return false; // "this", private, loopback
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link-local (cloud metadata lives here)
  if (a === 172 && b >= 16 && b <= 31) return false; // private
  if (a === 192 && b === 168) return false; // private
  if (a === 192 && b === 0 && p[2] === 0) return false; // IETF protocol assignments
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a >= 224) return false; // multicast + reserved + broadcast
  return true;
};

/** Is an IPv6 address publicly routable? Handles IPv4-mapped forms. */
const isPublicV6 = (ip: string): boolean => {
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^(?:0*:)*ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPublicV4(mapped[1]);
  // Only 2000::/3 is global unicast. Everything outside it (loopback,
  // link-local, unique local, multicast, NAT64) is refused.
  if (!/^[23][0-9a-f]{3}:/.test(lower)) return false;
  if (/^2001:0?db8:/.test(lower)) return false; // documentation
  if (/^2001:(?:0{1,4})?:/.test(lower)) return false; // Teredo, embeds an IPv4 address
  if (lower.startsWith("2002:")) return false; // 6to4, embeds an IPv4 address
  return true;
};

/** Is an IP literal publicly routable? Unknown/invalid → false. */
export const isPublicAddress = (ip: string): boolean => {
  const version = isIP(ip);
  if (version === 4) return isPublicV4(ip);
  if (version === 6) return isPublicV6(ip);
  return false;
};

/**
 * Hostname-level rejections that need no DNS: loopback names and the
 * reserved local-only TLDs. Everything else is decided by resolving it.
 */
export const isForbiddenHostname = (hostname: string): boolean => {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".home.arpa")) return true;
  const literal = h.startsWith("[") && h.endsWith("]") ? h.slice(1, -1) : h;
  if (isIP(literal)) return !isPublicAddress(literal);
  return false;
};
