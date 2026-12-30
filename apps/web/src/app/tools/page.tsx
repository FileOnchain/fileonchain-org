import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/PageShell";
import { PageHeader } from "@/components/layout/PageHeader";
import JsonLd from "@/components/JsonLd";
import { PUBLIC_PAGES } from "@/lib/public-pages";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { WEBSITE_ID, breadcrumbList } from "@/lib/structured-data";

export const metadata: Metadata = pageMetadata({
  title: "Free File Hash, Merkle, and CID Tools",
  description:
    "Free browser tools: hash a file with SHA-256, verify an evidence package, build a Merkle tree, canonicalize JSON, decode a CID, and size onchain storage.",
  path: "/tools",
});

/** Every tool in the page registry; adding one there lists it here. */
const TOOLS = PUBLIC_PAGES.filter((page) => page.section === "Tools" && page.path !== "/tools");

const inlineLink = "font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:text-primary";

export default function ToolsPage() {
  return (
    <PageShell size="default" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "CollectionPage",
            name: "FileOnChain tools",
            url: `${siteConfig.url}/tools`,
            isPartOf: { "@id": WEBSITE_ID },
            hasPart: TOOLS.map((tool) => ({
              "@type": "WebPage",
              name: tool.title,
              url: `${siteConfig.url}${tool.path}`,
            })),
          },
          breadcrumbList([
            ["Home", "/"],
            ["Tools", "/tools"],
          ]),
        ]}
      />
      <PageHeader
        className="mb-6"
        index="20"
        kicker="Tools"
        title="Free tools for hashing and checking files"
        lede="No account needed to use any of them. The hash, Merkle, JSON, and CID tools work entirely in your browser and send nothing out."
      />
      <ul className="mt-6 divide-y divide-border border-y border-border">
        {TOOLS.map((tool) => (
          <li key={tool.path} className="py-6">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              <Link href={tool.path} className="hover:text-primary">
                {tool.title}
              </Link>
            </h2>
            <p className="mt-2 max-w-[75ch] text-sm leading-relaxed text-muted">{tool.summary}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 max-w-[75ch] text-sm leading-relaxed text-muted">
        Not sure which one you need? Start with{" "}
        <Link href="/guides/hash-signature-or-timestamp" className={inlineLink}>
          hash, signature, or timestamp
        </Link>
        , or browse the <Link href="/guides" className={inlineLink}>guides</Link>. The code behind every tool is in the{" "}
        <a href={siteConfig.repo} className={inlineLink}>public repository</a>.
      </p>
    </PageShell>
  );
}
