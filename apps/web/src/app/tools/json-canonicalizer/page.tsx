import type { Metadata } from "next";
import JsonCanonicalizer from "@/components/tools/JsonCanonicalizer";
import ToolPage from "@/components/tools/ToolPage";
import { parseBlocks } from "@/lib/blog/parse";
import { pageMetadata } from "@/lib/seo";

const PATH = "/tools/json-canonicalizer";
const TITLE = "JSON canonicalizer and hash";
const DESCRIPTION =
  "Turn any JSON into its canonical form, with sorted keys and no spaces, and get the SHA-256. Finds duplicate keys. Runs in your browser, nothing is uploaded.";

export const metadata: Metadata = pageMetadata({
  title: "JSON Canonicalizer and SHA-256 Hash",
  description: DESCRIPTION,
  path: PATH,
});

const BODY = parseBlocks(`
## Why hash the canonical form?

Two programs can write the same data with different spacing or key order. The meaning is the same and the hashes are not. If both sides canonicalize first, they get the same bytes and the same hash, so a signature made by one can be checked by the other.

## What it does to your JSON

- Removes spaces and line breaks outside strings.
- Sorts the keys of every object, at every depth.
- Keeps arrays in their order, because order carries meaning.
- Rewrites numbers and escapes the way JavaScript does: \`1.50\` becomes \`1.5\`.

## What it refuses

| Input | Why |
| --- | --- |
| The same key twice in one object | Parsers silently keep one and drop the other |
| Whole numbers beyond 9,007,199,254,740,991 | JavaScript cannot hold them exactly. Write them as strings |
| \`-0\` | It is easy to lose in a round trip. Write \`0\` |
| A key named \`__proto__\` | JavaScript can drop it without an error |

## Is this RFC 8785?

It is close, and not the same specification. [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785), the JSON Canonicalization Scheme, also sorts keys by UTF-16 code unit, uses JavaScript number formatting, and forbids duplicate names. This page follows the FileOnChain Evidence Protocol, which refuses some input that RFC 8785 accepts, such as \`-0\`.

There is one more difference to watch for. Keys that are whole numbers, such as \`"9"\` and \`"10"\`, come out in numeric order here, because the JavaScript behind this page writes them that way. Strict UTF-16 order puts \`"10"\` first. The tool warns you when your document is affected.

If a system asks for RFC 8785, use a library written for it and test with its published vectors.
`);

const RELATED = [
  {
    href: "/glossary/canonical-json",
    title: "What is canonical JSON?",
    description: "The problem it solves and the rules that catch people out.",
  },
  {
    href: "/blog/a-digest-sees-canonical-json",
    title: "A digest sees canonical JSON",
    description: "How the verifier hashes a document you indented for reading.",
  },
  {
    href: "/glossary/envelope-digest",
    title: "What is an envelope digest?",
    description: "The canonical-form hash that evidence envelopes carry.",
  },
  {
    href: "/guides/why-a-sha-256-checksum-does-not-match",
    title: "Why a SHA-256 checksum does not match",
    description: "Line endings, encodings, and other small changes that alter a hash.",
  },
];

/** Canonical JSON and its digest, from `canonicalStringify` in `@fileonchain/protocol`. */
export default function JsonCanonicalizerPage() {
  return (
    <ToolPage
      path={PATH}
      title={TITLE}
      description={DESCRIPTION}
      category="DeveloperApplication"
      lede="Paste JSON to get one fixed way of writing it, and the SHA-256 of that form. Two files with the same data give the same hash, however they were formatted."
      body={BODY}
      related={RELATED}
    >
      <JsonCanonicalizer />
    </ToolPage>
  );
}
