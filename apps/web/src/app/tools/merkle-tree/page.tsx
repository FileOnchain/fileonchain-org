import type { Metadata } from "next";
import MerkleTreeTool from "@/components/tools/MerkleTreeTool";
import ToolPage from "@/components/tools/ToolPage";
import { parseBlocks } from "@/lib/blog/parse";
import { pageMetadata } from "@/lib/seo";

const PATH = "/tools/merkle-tree";
const TITLE = "Merkle tree calculator";
const DESCRIPTION =
  "Paste a list to get its SHA-256 Merkle root and the proof for any item, then check a proof against a root. Runs in your browser, nothing is uploaded.";

export const metadata: Metadata = pageMetadata({
  title: "Merkle Tree Calculator and Proof Checker",
  description: DESCRIPTION,
  path: PATH,
});

const BODY = parseBlocks(`
## How the root is computed

1. Each line is trimmed and hashed with SHA-256. If your lines are already SHA-256 values, they are used as they are.
2. Each digest becomes a leaf: \`SHA-256(0x00 || digest)\`.
3. Neighbours are joined: \`SHA-256(0x01 || left || right)\`. A node with no neighbour moves up unchanged.
4. This repeats until one value is left. That is the root.

The order of the lines matters. Sort them first if you want the same root every time.

## Why another calculator may give a different root

There is no single Merkle tree. Tools differ in ways that all change the result:

| | This page | Bitcoin block headers |
| --- | --- | --- |
| Hash | SHA-256, once | SHA-256, twice |
| Leaf and node prefixes | \`0x00\` and \`0x01\` | None |
| Odd node out | Moves up unchanged | Paired with a copy of itself |

The prefixes and the handling of odd nodes follow [RFC 9162](https://www.rfc-editor.org/rfc/rfc9162), the Certificate Transparency standard. The prefixes stop a node from being passed off as an item. Moving the odd node up, instead of copying it, stops two different lists from sharing one root.

One detail to know when you compare with other RFC 9162 software: the leaf here is the 32-byte SHA-256 of your item, not the item itself.

## How to check a proof

You need five things: the item's SHA-256, its position counting from 0, the number of items, the proof hashes in order, and the root. Open "Check a proof someone gave you" above and paste them in. Nobody has to show you the other items.

A list of 1,000 items needs at most 10 proof hashes. A list of 1,000,000 needs at most 20.

## What a proof shows

That the item is in the list the root was made from. It says nothing about when the list was made or who made it. For a date, the root has to be recorded somewhere public, through a [settlement receipt](/glossary/settlement-receipt).
`);

const RELATED = [
  {
    href: "/glossary/merkle-root",
    title: "What is a Merkle root?",
    description: "A three-file example, proof sizes, and the rules the Evidence Protocol uses.",
  },
  {
    href: "/guides/timestamp-many-files-at-once",
    title: "How to timestamp many files with one transaction",
    description: "Choosing between a plain list of hashes and a Merkle tree.",
  },
  {
    href: "/blog/an-inclusion-receipt-carries-one-leafs-path",
    title: "An inclusion receipt carries one leaf's path",
    description: "What a proof looks like inside an evidence envelope.",
  },
  {
    href: "/tools/file-hash",
    title: "SHA-256 file hash checker",
    description: "Hash the files first, then paste the values here.",
  },
];

/** Root and inclusion proofs, from `buildMerkleTree` in `@fileonchain/protocol`. */
export default function MerkleTreePage() {
  return (
    <ToolPage
      path={PATH}
      title={TITLE}
      description={DESCRIPTION}
      category="DeveloperApplication"
      lede="Paste a list, one item per line, to get one hash that stands for all of it. Pick any item to get the short proof that it belongs."
      body={BODY}
      related={RELATED}
    >
      <MerkleTreeTool />
    </ToolPage>
  );
}
