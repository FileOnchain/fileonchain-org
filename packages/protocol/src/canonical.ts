/**
 * Canonical JSON — the deterministic serialization every digest and
 * signature in the protocol is computed over.
 *
 * Rules (normative — see docs/protocol/evidence-protocol.md §6):
 * - Object keys sorted by UTF-16 code unit at every depth (the default
 *   ECMAScript string ordering). Note this differs from Unicode
 *   code-point order for astral-plane keys: a surrogate pair's first
 *   unit (0xD800–0xDBFF) sorts below BMP characters above it. Keys that
 *   look like whole numbers get no special treatment: "10" sorts before
 *   "9".
 * - Arrays serialized in place, order-significant.
 * - No insignificant whitespace; UTF-8 bytes of the resulting string.
 * - `undefined` object members are omitted (JSON.stringify semantics);
 *   `undefined` inside arrays is an error rather than a silent null.
 * - Non-finite numbers, BigInt, functions, and symbols are errors.
 * - Negative zero and integers outside the IEEE-754 safe range are
 *   errors — they cannot round-trip unambiguously.
 * - An own `"__proto__"` key is an error: ordinary assignment silently
 *   routes it to the prototype setter, so it cannot be represented
 *   faithfully and would otherwise vanish from the canonical bytes.
 * - Strings are NOT Unicode-normalized: producers must emit the exact
 *   code points they intend to sign. Numbers SHOULD be integers within
 *   the IEEE-754 safe range; fractional values are serialized with
 *   ECMAScript number-to-string, which conforming implementations must
 *   reproduce exactly (prefer strings for anything else).
 *
 * Duplicate-key caveat: JSON.parse silently keeps the last duplicate key,
 * so post-parse canonicalization cannot detect duplicates in the wire
 * form. Verifiers that need duplicate detection must scan the raw text
 * before parsing (`scanWireJson` in ./wire.ts; see the protocol spec's
 * security considerations).
 */

const canon = (v: unknown, path: string): string => {
  if (v === null) return "null";
  if (typeof v === "string" || typeof v === "boolean") return JSON.stringify(v);
  if (typeof v === "number") {
    if (!Number.isFinite(v)) {
      throw new Error(`Non-finite number at ${path} is not canonical JSON.`);
    }
    if (Object.is(v, -0)) {
      throw new Error(`Negative zero at ${path} is not canonical JSON (use 0, or a string).`);
    }
    if (Number.isInteger(v) && !Number.isSafeInteger(v)) {
      throw new Error(
        `Integer outside the IEEE-754 safe range at ${path} is not canonical JSON (use a string).`,
      );
    }
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) {
    // Array.from reads holes as undefined, so a sparse array is refused too.
    const items = Array.from(v as unknown[], (item, i) => {
      if (item === undefined) {
        throw new Error(`undefined array element at ${path}[${i}] is not canonical JSON.`);
      }
      return canon(item, `${path}[${i}]`);
    });
    return `[${items.join(",")}]`;
  }
  if (typeof v === "object") {
    // Members are written straight to text. Collecting them in an object
    // first would lose the sort: JavaScript enumerates integer-like keys
    // ("9", "10") before all others, in numeric order.
    const members: string[] = [];
    for (const key of Object.keys(v).sort()) {
      if (key === "__proto__") {
        throw new Error(
          `Own "__proto__" key at ${path} is not canonical JSON — it cannot be represented faithfully.`,
        );
      }
      const item = (v as Record<string, unknown>)[key];
      if (item === undefined) continue; // match JSON.stringify member semantics
      members.push(`${JSON.stringify(key)}:${canon(item, `${path}.${key}`)}`);
    }
    return `{${members.join(",")}}`;
  }
  throw new Error(`Value of type "${typeof v}" at ${path} is not canonical JSON.`);
};

/** Serialize `value` to its canonical JSON string. Throws on non-JSON values. */
export const canonicalStringify = (value: unknown): string => canon(value, "$");
