import { hexToBytes } from "@fileonchain/sdk";

/** Bits in a SHA-256 digest, and pillars in the hero sculpture. */
export const DIGEST_BITS = 256;

/** Digest hex to 256 zeros and ones, most significant bit first. */
export const digestToBits = (hex: string): Uint8Array => {
  const bits = new Uint8Array(DIGEST_BITS);
  hexToBytes(hex).forEach((byte, i) => {
    for (let b = 0; b < 8; b++) bits[i * 8 + b] = (byte >> (7 - b)) & 1;
  });
  return bits;
};

/** How many of the 256 bits differ between two digests. */
export const countChangedBits = (a: string, b: string): number => {
  const from = digestToBits(a);
  const to = digestToBits(b);
  return from.reduce((sum, bit, i) => sum + (bit === to[i] ? 0 : 1), 0);
};
