/**
 * Read a SHA-256 value a person pasted: bare hex, `sha256:<hex>`,
 * `SHA256 (file) = <hex>`, or a `<hex>  file` line from a checksum file.
 * Returns lowercase hex, or `null` when there is no single 64-character
 * value to compare with.
 */
export const parseExpectedSha256 = (input: string): string | null => {
  const matches = input.match(/(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/gi) ?? [];
  return matches.length === 1 ? matches[0].toLowerCase() : null;
};
