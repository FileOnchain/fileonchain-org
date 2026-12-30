import { buildMerkleTree, sha256HexUtf8, type MerkleTree } from "@fileonchain/protocol";

/** How `/tools/merkle-tree` reads each pasted line. */
export type LeafMode = "text" | "digest";

export interface MerkleInput {
  /** The non-empty lines, trimmed. */
  lines: string[];
  /** SHA-256 digest of each line, or the line itself in `digest` mode. */
  leaves: string[];
  /** Lines (1-based) that are not a digest in `digest` mode. */
  invalid: number[];
}

/** Enough for any list a person pastes, small enough to stay instant. */
export const MAX_LEAVES = 5000;

const HEX_DIGEST = /^[0-9a-f]{64}$/;

/**
 * Lines to leaves. In `digest` mode a `<hex>  <name>` line from a
 * `SHA256SUMS` file works too; only the digest is used.
 */
export const readLeaves = (text: string, mode: LeafMode): MerkleInput => {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (mode === "text") return { lines, leaves: lines.map(sha256HexUtf8), invalid: [] };
  const leaves = lines.map((line) => line.split(/\s+/)[0].toLowerCase());
  return { lines, leaves, invalid: leaves.flatMap((leaf, i) => (HEX_DIGEST.test(leaf) ? [] : [i + 1])) };
};

/** The tree, or `null` when there is nothing valid to build. */
export const treeFor = ({ leaves, invalid }: MerkleInput): MerkleTree | null =>
  leaves.length > 0 && leaves.length <= MAX_LEAVES && invalid.length === 0 ? buildMerkleTree(leaves) : null;

/** Split a pasted proof into hashes, whatever separates them. */
export const readProof = (text: string): string[] => text.toLowerCase().match(/[0-9a-f]{64}/g) ?? [];
