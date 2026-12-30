import { base16 } from "multiformats/bases/base16";
import { base32 } from "multiformats/bases/base32";
import { base36 } from "multiformats/bases/base36";
import { base58btc } from "multiformats/bases/base58";
import { CID } from "multiformats/cid";
import { create as createDigest } from "multiformats/hashes/digest";
import { bytesToHex, hexToBytes } from "@fileonchain/protocol";

/**
 * Reads a CID into its parts for `/tools/cid-decoder`. Pure and
 * synchronous: decoding is arithmetic on the string, no network involved.
 */

/** Names from the multicodec table (github.com/multiformats/multicodec). */
const CODECS: Record<number, string> = {
  0x51: "cbor",
  0x55: "raw",
  0x70: "dag-pb",
  0x71: "dag-cbor",
  0x72: "libp2p-key",
  0x78: "git-raw",
  0x0129: "dag-json",
  0x0200: "json",
  0x0202: "car",
};

const HASHES: Record<number, string> = {
  0x00: "identity",
  0x12: "sha2-256",
  0x13: "sha2-512",
  0x16: "sha3-256",
  0x1e: "blake3",
  // Not in the multicodec table. `@autonomys/auto-dag-data`, which computes
  // FileOnChain's CIDs, writes BLAKE3 digests under this code.
  0x1f: "blake3, Autonomys",
  0xb220: "blake2b-256",
};

export const RAW_CODEC = 0x55;
export const DAG_PB_CODEC = 0x70;
export const SHA2_256 = 0x12;

const BASES = {
  b: { name: "base32", decoder: base32 },
  z: { name: "base58btc", decoder: base58btc },
  k: { name: "base36", decoder: base36 },
  f: { name: "base16", decoder: base16 },
} as const;

const label = (table: Record<number, string>, code: number): string =>
  `${table[code] ?? "unknown"} (0x${code.toString(16).padStart(2, "0")})`;

export interface DecodedCid {
  version: 0 | 1;
  /** Text encoding of the string that was pasted. */
  base: string;
  codec: string;
  hash: string;
  digestBits: number;
  digestHex: string;
  /** The same identifier as CIDv1 in base32, the form FileOnChain uses. */
  v1: string;
  /** The same identifier as CIDv0; only `dag-pb` with SHA-256 has one. */
  v0: string | null;
  /**
   * `true` when the digest inside is the plain SHA-256 of the content:
   * a single block of raw bytes hashed with SHA-256.
   */
  digestIsFileSha256: boolean;
}

const HEX_DIGEST = /^[0-9a-f]{64}$/i;

/** Strip what people paste around a CID: `ipfs://`, a gateway URL, a path. */
export const extractCid = (input: string): string => {
  const text = input.trim();
  const inPath = /(?:^ipfs:\/\/|\/ipfs\/)([^/?#\s]+)/i.exec(text);
  if (inPath) return inPath[1];
  const subdomain = /^https?:\/\/([a-z0-9]+)\.ipfs\./i.exec(text);
  return subdomain ? subdomain[1] : text;
};

const parse = (text: string): { cid: CID; base: string } => {
  if (/^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(text)) return { cid: CID.parse(text), base: "base58btc" };
  const base = BASES[text[0] as keyof typeof BASES];
  if (!base) {
    throw new Error("A CID starts with Qm, b, z, k, or f. Check that the whole string was copied.");
  }
  return { cid: CID.parse(text, base.decoder), base: base.name };
};

/** Decode a CID string. Throws an `Error` with a readable message. */
export const decodeCid = (input: string): DecodedCid => {
  const text = extractCid(input);
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(text);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("A CID starts with")) throw error;
    throw new Error("This is not a complete CID. A character may be missing or changed.");
  }
  const { cid, base } = parsed;
  const { code: hashCode, digest } = cid.multihash;
  return {
    version: cid.version,
    base,
    codec: label(CODECS, cid.code),
    hash: label(HASHES, hashCode),
    digestBits: digest.length * 8,
    digestHex: bytesToHex(digest),
    v1: cid.toV1().toString(base32),
    v0:
      cid.code === DAG_PB_CODEC && hashCode === SHA2_256 && digest.length === 32 ? cid.toV0().toString() : null,
    digestIsFileSha256: cid.code === RAW_CODEC && hashCode === SHA2_256,
  };
};

export const isSha256Hex = (input: string): boolean => HEX_DIGEST.test(input.trim());

/** The raw-codec CIDv1 for a file's SHA-256, valid when the file is one block. */
export const rawCidFromSha256 = (hex: string): string =>
  CID.createV1(RAW_CODEC, createDigest(SHA2_256, hexToBytes(hex.trim().toLowerCase()))).toString(base32);
