import { canonicalStringify, scanWireJson, sha256HexUtf8 } from "@fileonchain/protocol";

export type CanonicalResult =
  | {
      ok: true;
      canonical: string;
      sha256: string;
      bytes: number;
      changed: boolean;
      /**
       * `true` when an object's keys did not come out in UTF-16 order.
       * JavaScript always writes whole-number keys first, in numeric order,
       * so another implementation of the same rules may give other bytes.
       */
      numericKeyOrder: boolean;
    }
  | { ok: false; error: string };

const hasUnsortedKeys = (value: unknown): boolean => {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasUnsortedKeys);
  const keys = Object.keys(value);
  return keys.some((key, i) => i > 0 && keys[i - 1] > key) || Object.values(value).some(hasUnsortedKeys);
};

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
      numericKeyOrder: hasUnsortedKeys(JSON.parse(canonical)),
    };
  } catch (error) {
    return { ok: false, error: `Refused: ${error instanceof Error ? error.message : "not canonical JSON"}` };
  }
};
