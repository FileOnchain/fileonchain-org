import { describe, expect, it } from "vitest";
import { sha256HexUtf8, verifyMerkleInclusion } from "@fileonchain/protocol";
import { canonicalizeJson } from "@/lib/tools/canonicalize";
import { decodeCid, rawCidFromSha256 } from "@/lib/tools/cid";
import { MAX_LEAVES, readLeaves, readProof, treeFor } from "@/lib/tools/merkle";

/** The CID specification's own example, and the digest it documents. */
const SPEC_CID = "zb2rhe5P4gXftAwvA4eXQ5HJwsER2owDyS9sKaQRRVQPn93bA";
const SPEC_DIGEST = "6e6ff7950a36187a801613426e858dce686cd7d7e3c0fc42ee0330072d245c95";
/** The IPFS documentation's Ubuntu example, and the digest it documents. */
const DOCS_CID = "QmPK1s3pNYLi9ERiq3BDxKa4XosgWwFRQUydHUtz4YgpqB";
const DOCS_DIGEST = "0e7071c59df3b9454d1d18a15270aa36d54f89606a576dc621757afd44ad1d2e";

describe("decodeCid", () => {
  it("reads a raw CIDv1 as the file's own SHA-256", () => {
    const decoded = decodeCid(SPEC_CID);
    expect(decoded).toMatchObject({
      version: 1,
      base: "base58btc",
      codec: "raw (0x55)",
      hash: "sha2-256 (0x12)",
      digestHex: SPEC_DIGEST,
      v0: null,
      digestIsFileSha256: true,
    });
    expect(rawCidFromSha256(SPEC_DIGEST)).toBe(decoded.v1);
    expect(decodeCid(decoded.v1).digestHex).toBe(SPEC_DIGEST);
  });

  it("reads a CIDv0 and converts it both ways", () => {
    const decoded = decodeCid(DOCS_CID);
    expect(decoded).toMatchObject({ version: 0, codec: "dag-pb (0x70)", digestHex: DOCS_DIGEST, digestIsFileSha256: false });
    expect(decodeCid(decoded.v1).v0).toBe(DOCS_CID);
  });

  it("names the hash code FileOnChain's own CIDs carry", async () => {
    const { cidFromBlakeHash, cidToString } = await import("@autonomys/auto-dag-data");
    const decoded = decodeCid(cidToString(cidFromBlakeHash(Buffer.alloc(32, 7))));
    expect(decoded).toMatchObject({ codec: "raw (0x55)", hash: "blake3, Autonomys (0x1f)", digestIsFileSha256: false });
    expect(decoded.v1).toMatch(/^bafkr6i/);
  });

  it("accepts ipfs:// and gateway URLs", () => {
    const { v1 } = decodeCid(DOCS_CID);
    for (const url of [`ipfs://${v1}`, `https://ipfs.io/ipfs/${v1}/readme.md?x=1`, `https://${v1}.ipfs.dweb.link/`]) {
      expect(decodeCid(url).digestHex).toBe(DOCS_DIGEST);
    }
  });

  it("explains a string that is not a CID", () => {
    expect(() => decodeCid("hello")).toThrow(/starts with/);
    expect(() => decodeCid("")).toThrow(/starts with/);
    expect(() => decodeCid(SPEC_CID.slice(0, -4))).toThrow(/not a complete CID/);
  });
});

describe("Merkle tool", () => {
  it("builds proofs that verify for every leaf, at odd and even sizes", () => {
    for (const size of [1, 2, 3, 5, 8]) {
      const input = readLeaves(Array.from({ length: size }, (_, i) => `file ${i}`).join("\n"), "text");
      const tree = treeFor(input)!;
      input.leaves.forEach((leaf, i) => {
        const proof = readProof(tree.proofFor(i).join(", "));
        expect(verifyMerkleInclusion(leaf, i, proof, tree.root, tree.leafCount)).toBe(true);
        expect(verifyMerkleInclusion(sha256HexUtf8("other"), i, proof, tree.root, tree.leafCount)).toBe(false);
      });
    }
  });

  it("reads SHA256SUMS lines and names the bad ones", () => {
    const digest = sha256HexUtf8("a");
    expect(readLeaves(`${digest}  ./a.txt\n\n${digest.toUpperCase()}`, "digest").leaves).toEqual([digest, digest]);
    const bad = readLeaves(`${digest}\nnope`, "digest");
    expect(bad.invalid).toEqual([2]);
    expect(treeFor(bad)).toBeNull();
  });

  it("builds nothing from an empty or oversized list", () => {
    expect(treeFor(readLeaves(" \n", "text"))).toBeNull();
    expect(treeFor(readLeaves("a\n".repeat(MAX_LEAVES + 1), "text"))).toBeNull();
  });
});

describe("canonicalizeJson", () => {
  it("gives two spellings of one document the same hash", () => {
    const a = canonicalizeJson('{ "size": 41, "name": "run-42.txt" }');
    const b = canonicalizeJson('{"name":"run-42.txt","size":41}');
    expect(a).toMatchObject({ ok: true, canonical: '{"name":"run-42.txt","size":41}', changed: true });
    expect(b).toMatchObject({ ok: true, changed: false });
    expect(a.ok && b.ok && a.sha256 === b.sha256).toBe(true);
  });

  it("sorts whole-number keys as text, which JavaScript objects do not", () => {
    const sorted = '{"10":1,"9":2}';
    expect(canonicalizeJson(sorted)).toMatchObject({ ok: true, canonical: sorted, changed: false });
    expect(canonicalizeJson('{"9":2,"10":1}')).toMatchObject({ ok: true, canonical: sorted, changed: true });
  });

  it("refuses what it cannot represent, with a reason", () => {
    for (const [text, reason] of [
      ['{"a":1,"a":2}', /duplicate key "a"/],
      ['{"a":-0}', /Negative zero/],
      ['{"a":9007199254740993}', /safe range/],
      ["{a:1}", /Not valid JSON/],
      ["", /Not valid JSON/],
    ] as const) {
      const result = canonicalizeJson(text);
      expect(result.ok ? "" : result.error).toMatch(reason);
    }
  });
});
