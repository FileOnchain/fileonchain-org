import type { Metadata } from "next";
import CidDecoder from "@/components/tools/CidDecoder";
import ToolPage from "@/components/tools/ToolPage";
import { parseBlocks } from "@/lib/blog/parse";
import { pageMetadata } from "@/lib/seo";

const PATH = "/tools/cid-decoder";
const TITLE = "CID decoder";
const DESCRIPTION =
  "Decode an IPFS CID into its version, codec, hash function, and hex digest, convert between CIDv0 and CIDv1, or turn a SHA-256 into a CID. No network needed.";

export const metadata: Metadata = pageMetadata({
  title: "CID Decoder: CIDv0, CIDv1, SHA-256",
  description: DESCRIPTION,
  path: PATH,
});

const BODY = parseBlocks(`
## How to read a CID by its first letters

| Starts with | Usually means |
| --- | --- |
| \`Qm\` | CIDv0: base58, \`dag-pb\`, SHA-256. Always 46 characters |
| \`bafybei\` | CIDv1: base32, \`dag-pb\`, SHA-256 |
| \`bafkrei\` | CIDv1: base32, raw bytes, SHA-256 |
| \`bafkr6i\` | CIDv1: base32, raw bytes, BLAKE3 as Autonomys tools label it |
| \`z\` | CIDv1 written in base58 |
| \`k\` | CIDv1 written in base36, common for IPNS names |
| \`f\` | CIDv1 written in hexadecimal |

The letters repeat because every CID of one kind starts with the same few bytes.

## Is the digest the SHA-256 of my file?

Only when the content type is \`raw\` and the hash is \`sha2-256\`. Then the file was added as one block, and the digest is the file's plain SHA-256.

With \`dag-pb\`, the digest is the hash of a small structure that points at the pieces of the file. It never matches a checksum of the file. The [IPFS documentation](https://docs.ipfs.tech/concepts/content-addressing/) walks through an example. The CIDs that FileOnChain computes hold a BLAKE3 digest of the file's structure, under code \`0x1f\`, which the Autonomys library uses and the [multicodec table](https://github.com/multiformats/multicodec/blob/master/table.csv) does not list. To compare files, use their [SHA-256](/tools/file-hash) and not a digest taken from the CID.

## CIDv0 or CIDv1?

They can name the same content. Version 0 has one fixed format. Version 1 states its encoding, content type, and hash, so it can use others. A CIDv1 converts back to version 0 only if it uses \`dag-pb\` with SHA-256.

Changing the version or the text encoding does not change the digest. Compare digests, not strings.

## What decoding cannot tell you

A CID does not say what the file is called, who added it, when, or whether anyone still hosts it. To see whether a CID was recorded on a network, look it up in the [explorer](/explorer).
`);

const RELATED = [
  {
    href: "/glossary/cid",
    title: "What is a CID?",
    description: "An address made from a file's content instead of its location.",
  },
  {
    href: "/glossary/multihash",
    title: "What is a multihash?",
    description: "The two bytes that say which hash function made a digest.",
  },
  {
    href: "/compare/fileonchain-vs-ipfs",
    title: "FileOnChain vs IPFS",
    description: "Moving files around, or recording evidence about them.",
  },
  {
    href: "/explorer",
    title: "Onchain file and CID explorer",
    description: "See which networks recorded a CID, and when.",
  },
];

/** CID parts and conversions, decoded in the page. */
export default function CidDecoderPage() {
  return (
    <ToolPage
      path={PATH}
      title={TITLE}
      description={DESCRIPTION}
      category="DeveloperApplication"
      lede="Paste a CID to see its version, content type, hash function, and digest, and to convert it between version 0 and version 1. Paste a SHA-256 to get the matching CID."
      body={BODY}
      related={RELATED}
    >
      <CidDecoder />
    </ToolPage>
  );
}
