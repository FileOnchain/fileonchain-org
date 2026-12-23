import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/PageShell";
import { PageHeader } from "@/components/layout/PageHeader";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import DocList from "@/components/learn/DocList";
import { loadLearnDocs } from "@/lib/learn/load";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { WEBSITE_ID, breadcrumbList } from "@/lib/structured-data";

export const metadata: Metadata = pageMetadata({
  title: "FileOnChain Alternatives and Comparisons",
  description:
    "How FileOnChain compares with OpenTimestamps, C2PA, Sigstore, RFC 3161 timestamps, IPFS, and AI observability tools, and when to pick each one.",
  path: "/compare",
});

/** One row per approach: the job it does best, from each comparison page. */
const OVERVIEW = {
  kind: "table" as const,
  header: ["If you mainly need", "Start with", "Why"],
  rows: [
    ["A free Bitcoin timestamp for a file", "[OpenTimestamps](/compare/fileonchain-vs-opentimestamps)", "Public calendars aggregate many files into one Bitcoin transaction"],
    ["Provenance embedded in photos and video", "[C2PA](/compare/fileonchain-vs-c2pa)", "Content Credentials travel inside the media file"],
    ["Signed packages and container images", "[Sigstore](/compare/fileonchain-vs-sigstore)", "Keyless signing tied to an identity, logged in Rekor"],
    ["A timestamp from a named authority", "[RFC 3161](/compare/fileonchain-vs-rfc-3161-timestamping)", "A timestamping authority signs the time"],
    ["Files people can fetch by content", "[IPFS](/compare/fileonchain-vs-ipfs)", "Content-addressed retrieval between nodes"],
    ["Debugging an AI agent", "[An observability platform](/compare/fileonchain-vs-ai-observability)", "Searchable traces, costs, and evaluations"],
    ["One portable document with signatures, claims, and receipts from several systems", "FileOnChain", "The evidence envelope carries all of it and verifies locally"],
  ],
};

export default async function ComparePage() {
  const docs = await loadLearnDocs("compare");
  return (
    <PageShell size="default" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "CollectionPage",
            name: "FileOnChain comparisons",
            url: `${siteConfig.url}/compare`,
            isPartOf: { "@id": WEBSITE_ID },
            hasPart: docs.map((doc) => ({
              "@type": "Article",
              headline: doc.title,
              url: `${siteConfig.url}${doc.path}`,
            })),
          },
          breadcrumbList([
            ["Home", "/"],
            ["Comparisons", "/compare"],
          ]),
        ]}
      />
      <PageHeader
        className="mb-6"
        index="18"
        kicker="Comparisons"
        title="FileOnChain compared with other tools"
        lede="Several open tools prove something about a file. They answer different questions, and some work well together. Facts about other projects link to that project's own documentation."
      />
      <PostBody blocks={[OVERVIEW]} />
      <DocList docs={docs} />
      <p className="mt-8 text-sm leading-relaxed text-muted">
        Something out of date?{" "}
        <Link href="/contact" className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:text-primary">
          Tell us
        </Link>{" "}
        and we will correct it.
      </p>
    </PageShell>
  );
}
