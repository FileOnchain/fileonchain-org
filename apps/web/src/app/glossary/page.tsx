import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/PageShell";
import { PageHeader } from "@/components/layout/PageHeader";
import JsonLd from "@/components/JsonLd";
import { loadLearnDocs } from "@/lib/learn/load";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { GLOSSARY_ID, ORGANIZATION_ID, breadcrumbList } from "@/lib/structured-data";

export const metadata: Metadata = pageMetadata({
  title: "Glossary of Verifiable Evidence Terms",
  description:
    "Plain definitions for evidence envelopes, signatures, settlement receipts, proof of existence, trusted timestamps, CIDs, Merkle roots, and anchoring.",
  path: "/glossary",
});

export default async function GlossaryPage() {
  const terms = await loadLearnDocs("glossary");
  const letters = [...new Set(terms.map((term) => term.title[0].toUpperCase()))];
  return (
    <PageShell size="default" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "DefinedTermSet",
            "@id": GLOSSARY_ID,
            name: "FileOnChain glossary",
            url: `${siteConfig.url}/glossary`,
            publisher: { "@id": ORGANIZATION_ID },
            hasDefinedTerm: terms.map((term) => ({
              "@type": "DefinedTerm",
              name: term.title,
              description: term.answer,
              url: `${siteConfig.url}${term.path}`,
            })),
          },
          breadcrumbList([
            ["Home", "/"],
            ["Glossary", "/glossary"],
          ]),
        ]}
      />
      <PageHeader
        className="mb-6"
        index="19"
        kicker="Glossary"
        title="Glossary of file evidence terms"
        lede="Terms used by the Evidence Protocol, the verifier, and this site. The specification is normative; these are the plain versions."
      />
      <nav aria-label="Jump to letter" className="flex flex-wrap gap-1">
        {letters.map((letter) => (
          <a
            key={letter}
            href={`#letter-${letter.toLowerCase()}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border font-mono text-sm text-muted transition-colors duration-base hover:border-primary/50 hover:text-foreground"
          >
            {letter}
          </a>
        ))}
      </nav>
      {letters.map((letter) => (
        <section key={letter} id={`letter-${letter.toLowerCase()}`} className="scroll-mt-24 border-t border-border pt-6 mt-8">
          <h2 className="font-mono text-sm text-primary">{letter}</h2>
          <dl className="mt-3 space-y-6">
            {terms
              .filter((term) => term.title[0].toUpperCase() === letter)
              .map((term) => (
                <div key={term.slug} id={term.slug} className="scroll-mt-24">
                  <dt className="font-semibold text-foreground">
                    {term.hasPage ? (
                      <Link href={term.path} className="underline decoration-primary/40 underline-offset-4 hover:text-primary">
                        {term.title}
                      </Link>
                    ) : (
                      term.title
                    )}
                    {term.aliases.length > 0 ? (
                      <span className="ml-2 text-sm font-normal text-muted">{term.aliases.join(", ")}</span>
                    ) : null}
                  </dt>
                  <dd className="mt-1 max-w-[75ch] text-sm leading-relaxed text-muted">{term.answer}</dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </PageShell>
  );
}
