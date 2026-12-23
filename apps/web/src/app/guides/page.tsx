import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/PageShell";
import { PageHeader } from "@/components/layout/PageHeader";
import JsonLd from "@/components/JsonLd";
import DocList from "@/components/learn/DocList";
import { loadLearnDocs } from "@/lib/learn/load";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { WEBSITE_ID, breadcrumbList } from "@/lib/structured-data";

export const metadata: Metadata = pageMetadata({
  title: "Guides: Prove, Store and Verify Files",
  description:
    "Step-by-step guides: prove a file existed on a date, store a file onchain, verify an evidence package offline, read a report, and seal a release.",
  path: "/guides",
});

const inlineLink = "font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:text-primary";

export default async function GuidesPage() {
  const guides = await loadLearnDocs("guides");
  return (
    <PageShell size="default" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "CollectionPage",
            name: "FileOnChain guides",
            url: `${siteConfig.url}/guides`,
            isPartOf: { "@id": WEBSITE_ID },
            hasPart: guides.map((doc) => ({
              "@type": "TechArticle",
              headline: doc.title,
              url: `${siteConfig.url}${doc.path}`,
            })),
          },
          breadcrumbList([
            ["Home", "/"],
            ["Guides", "/guides"],
          ]),
        ]}
      />
      <PageHeader
        className="mb-6"
        index="17"
        kicker="Guides"
        title="Guides to proving, storing, and verifying files"
        lede="Each guide starts with the short answer, then the steps, then what the result does and does not show."
      />
      <DocList docs={guides} />
      <p className="mt-8 max-w-[75ch] text-sm leading-relaxed text-muted">
        Choosing between approaches? See how FileOnChain{" "}
        <Link href="/compare" className={inlineLink}>compares with other tools</Link>. Meeting a word for the
        first time? The <Link href="/glossary" className={inlineLink}>glossary</Link> defines it. To work on a
        file now, use the <Link href="/tools/file-hash" className={inlineLink}>SHA-256 file hash checker</Link> or
        the <Link href="/tools/storage-calculator" className={inlineLink}>onchain storage calculator</Link>.
      </p>
    </PageShell>
  );
}
