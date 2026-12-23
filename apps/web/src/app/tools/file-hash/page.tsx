import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import Breadcrumbs, { type Crumbs } from "@/components/learn/Breadcrumbs";
import RelatedLinks from "@/components/learn/RelatedLinks";
import FileHashTool from "@/components/tools/FileHashTool";
import { parseBlocks } from "@/lib/blog/parse";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { ORGANIZATION_ID, breadcrumbList } from "@/lib/structured-data";

const TITLE = "SHA-256 file hash checker";
const DESCRIPTION =
  "Get the SHA-256 hash of any file in your browser and compare it with a checksum. The file is never uploaded. Commands for macOS, Linux, and Windows too.";

export const metadata: Metadata = pageMetadata({
  title: "SHA-256 File Hash Checker, No Upload",
  description: DESCRIPTION,
  path: "/tools/file-hash",
});

const CRUMBS: Crumbs = [
  ["Home", "/"],
  ["Guides", "/guides"],
  [TITLE, "/tools/file-hash"],
];

const BODY = parseBlocks(`
## How to check a download

1. Find the SHA-256 value the publisher lists, often in a file called \`SHA256SUMS\` or \`checksums.txt\`.
2. Drop your downloaded file above and paste that value.
3. A match means the two files are identical, byte for byte. If they differ, download the file again from the official source.

Get the checksum from somewhere other than the download itself. If one attacker controls both, they will match.

## The same check without a browser

| System | Command |
| --- | --- |
| macOS | \`shasum -a 256 file.zip\` |
| Linux | \`sha256sum file.zip\` |
| Windows PowerShell | \`Get-FileHash file.zip -Algorithm SHA256\` |
| Windows Command Prompt | \`certutil -hashfile file.zip SHA256\` |

Windows may print the value in capitals. Letter case does not matter.

## What a matching hash shows

That your copy has not changed since the checksum was made. It does not show who made the file, when, or whether it is safe to open. A [signature](/glossary/artifact-signature) names a key, and a [settlement receipt](/glossary/settlement-receipt) adds a date.

To be able to show later that you had this file today, [record its hash on a public network](/guides/prove-a-file-existed-on-a-date).
`);

const RELATED = [
  {
    href: "/guides/prove-a-file-existed-on-a-date",
    title: "How to prove a file existed on a certain date",
    description: "Record the hash you just computed so that others can check it later.",
  },
  {
    href: "/guides/timestamp-many-files-at-once",
    title: "How to timestamp many files with one transaction",
    description: "Put every hash in one manifest and seal only that.",
  },
  {
    href: "/glossary/sha-256-digest",
    title: "What is a SHA-256 digest?",
    description: "What changes a digest, what does not, and how it differs from a CID.",
  },
  {
    href: "/verify",
    title: "Verify an evidence package",
    description: "Check a file against sealed evidence, with signatures and receipts.",
  },
];

/** Hash a file locally and compare it with a published checksum. */
export default function FileHashPage() {
  return (
    <PageShell size="narrow" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "WebApplication",
            "@id": `${siteConfig.url}/tools/file-hash#app`,
            name: TITLE,
            url: `${siteConfig.url}/tools/file-hash`,
            description: DESCRIPTION,
            applicationCategory: "SecurityApplication",
            operatingSystem: "Any (runs in a web browser)",
            browserRequirements: "Requires JavaScript",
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
          Drop a file to get its SHA-256 hash, or paste a checksum to see whether your copy matches. The file stays on
          your device.
        </p>
      </header>
      <FileHashTool />
      <PostBody blocks={BODY} />
      <RelatedLinks links={RELATED} title="Read next" />
    </PageShell>
  );
}
