import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import Breadcrumbs, { type Crumbs } from "@/components/learn/Breadcrumbs";
import RelatedLinks from "@/components/learn/RelatedLinks";
import StorageCalculator from "@/components/tools/StorageCalculator";
import { parseBlocks } from "@/lib/blog/parse";
import { SAMPLE_SIZES, chunksFor, storageRows } from "@/lib/networks/pages";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { ORGANIZATION_ID, breadcrumbList } from "@/lib/structured-data";

const TITLE = "Onchain storage calculator";
const DESCRIPTION =
  "How many chunks does it take to store a file on Autonomys, Solana, EVM, NEAR, Sui, and other blockchains? Enter a size, or read the table by file size.";

export const metadata: Metadata = pageMetadata({
  title: "Onchain Storage Calculator by Network",
  description: DESCRIPTION,
  path: "/tools/storage-calculator",
});

const CRUMBS: Crumbs = [
  ["Home", "/"],
  ["Guides", "/guides"],
  [TITLE, "/tools/storage-calculator"],
];

const count = (value: number | null): string => (value === null ? "Hash only" : value.toLocaleString("en-US"));

const SIZE_TABLE = {
  kind: "table" as const,
  header: ["Network family", ...SAMPLE_SIZES.map(({ label }) => label)],
  rows: storageRows().map((row) => [
    row.name,
    ...SAMPLE_SIZES.map(({ bytes }) => count(chunksFor(row.family, bytes))),
  ]),
};

const BODY = parseBlocks(`
## How the numbers are worked out

Each network limits how much one transaction can carry. FileOnChain wraps every chunk in a small JSON message (about 320 bytes) and encodes the file's bytes as base64, which adds a third. What is left is the room for your file:

\`\`\`text
file bytes per chunk = (message size - 320) x 3/4, rounded down to a multiple of 64
chunks = file size / file bytes per chunk, rounded up
\`\`\`

A chunk never holds more than 64 KiB, even where a network would allow more. Cosmos Hub memos are smaller than the wrapper alone, so that network can record a hash and no file bytes.

These limits are the ones the FileOnChain SDK applies. Another tool with a different format can fit more or less. Sizes here are binary: 1 MB means 1,048,576 bytes.

## Chunks are not always transactions

Autonomys groups several chunks in one batch, and Sui and Starknet can do the same, so you may sign fewer times than the table suggests. One last entry for the whole file is added after the chunks.

## Why there is no price here

Fees move with demand and with the price of each network's token, so a fixed number would soon be wrong. The [upload page](/upload-file) shows an estimate for your file before you sign.

## Do you need to store the file at all?

Often not. To show that a file existed and has not changed, one small entry with its hash is enough, whatever the file's size. See [how to prove a file existed on a certain date](/guides/prove-a-file-existed-on-a-date).
`);

const RELATED = [
  {
    href: "/guides/store-a-file-on-chain",
    title: "How to store a file on a blockchain",
    description: "When it makes sense, the steps, and how to read the file back.",
  },
  {
    href: "/integrations/substrate",
    title: "Store and anchor files on Autonomys",
    description: "The suggested network for file bytes, with 64 KiB chunks.",
  },
  {
    href: "/compare/fileonchain-vs-ipfs",
    title: "FileOnChain vs IPFS",
    description: "Moving files around, or recording evidence about them.",
  },
  {
    href: "/integrations",
    title: "All networks and integrations",
    description: "Every network in the registry with its current integration status.",
  },
];

/** Chunk counts per network family, from the SDK's own transport limits. */
export default function StorageCalculatorPage() {
  return (
    <PageShell size="narrow" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "WebApplication",
            "@id": `${siteConfig.url}/tools/storage-calculator#app`,
            name: TITLE,
            url: `${siteConfig.url}/tools/storage-calculator`,
            description: DESCRIPTION,
            applicationCategory: "UtilitiesApplication",
            operatingSystem: "Any (runs in a web browser)",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            publisher: { "@id": ORGANIZATION_ID },
          },
          breadcrumbList(CRUMBS),
        ]}
      />
      <Breadcrumbs items={CRUMBS} />
      <header className="mb-8 mt-6">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{TITLE}</h1>
        <p className="mt-4 text-pretty text-lg leading-relaxed text-foreground/90">
          Storing 1 MB takes 16 chunks on Autonomys or an EVM chain and 4,096 on Solana. Enter a file size to see every
          network family.
        </p>
      </header>
      <StorageCalculator />
      <section className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Chunks by file size</h2>
        <PostBody blocks={[SIZE_TABLE]} />
      </section>
      <PostBody blocks={BODY} />
      <RelatedLinks links={RELATED} title="Read next" />
    </PageShell>
  );
}
