import { canonicalStringify, scanWireJson, sha256HexUtf8 } from "@fileonchain/protocol";

export type CanonicalResult =
  | {
      ok: true;
      canonical: string;
      sha256: string;
      bytes: number;
      changed: boolean;
    }
  | { ok: false; error: string };

/**
 * Canonicalize JSON text by the Evidence Protocol's rules. Duplicate keys
 * are checked on the raw text, because `JSON.parse` drops them silently.
 */
export const canonicalizeJson = (text: string): CanonicalResult => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: `Not valid JSON. ${error instanceof Error ? error.message : ""}`.trim() };
  }
  const problems = scanWireJson(text);
  if (problems.length > 0) return { ok: false, error: `Refused: ${problems.join("; ")}.` };
  try {
    const canonical = canonicalStringify(value);
    return {
      ok: true,
      canonical,
      sha256: sha256HexUtf8(canonical),
      bytes: new TextEncoder().encode(canonical).length,
      changed: canonical !== text,
    };
  } catch (error) {
    return { ok: false, error: `Refused: ${error instanceof Error ? error.message : "not canonical JSON"}` };
  }
};
