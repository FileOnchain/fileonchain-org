import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CHAIN_FAMILIES,
  CHAIN_STATUS_LABELS,
  FAMILY_PAYLOAD_BUDGET_BYTES,
  INTEGRATION_STATUS_LABELS,
  getChainsByFamily,
  getChunkDataBudget,
  getIntegrationStatus,
} from "@fileonchain/sdk";
import { PageShell } from "@/components/layout/PageShell";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import Breadcrumbs, { type Crumbs } from "@/components/learn/Breadcrumbs";
import RelatedLinks from "@/components/learn/RelatedLinks";
import { FAMILY_TRANSPORTS } from "@/lib/networks/families";
import {
  SAMPLE_SIZES,
  chunksFor,
  familyAnswer,
  familyDescription,
  familyPath,
  familyTitle,
  isFamily,
  isFamilyIndexable,
} from "@/lib/networks/pages";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { ORGANIZATION_ID, WEBSITE_ID, breadcrumbList } from "@/lib/structured-data";

export const dynamicParams = false;

export const generateStaticParams = () => CHAIN_FAMILIES.map((family) => ({ family }));

interface FamilyPageProps {
  params: Promise<{ family: string }>;
}

export async function generateMetadata({ params }: FamilyPageProps): Promise<Metadata> {
  const { family } = await params;
  if (!isFamily(family)) return {};
  return pageMetadata({
    title: familyTitle(family),
    description: familyDescription(family),
    path: familyPath(family),
    index: isFamilyIndexable(family),
  });
}

const count = (value: number): string => value.toLocaleString("en-US");

const RELATED = [
  {
    href: "/tools/storage-calculator",
    title: "Onchain storage calculator",
    description: "How many chunks a file of any size needs on each network family.",
  },
  {
    href: "/guides/prove-a-file-existed-on-a-date",
    title: "How to prove a file existed on a certain date",
    description: "Hash the file, record the hash, keep the original. Step by step, with the limits.",
  },
  {
    href: "/glossary/settlement-receipt",
    title: "What is a settlement receipt?",
    description: "The record of an anchor inside an evidence envelope, and how it is checked.",
  },
  {
    href: "/integrations",
    title: "All networks and integrations",
    description: "Every network in the registry with its current integration status.",
  },
];

/** One chain family: what is open, how an anchor travels, and what fits. */
export default async function FamilyPage({ params }: FamilyPageProps) {
  const { family } = await params;
  if (!isFamily(family)) notFound();

  const transport = FAMILY_TRANSPORTS[family];
  const chains = getChainsByFamily(family);
  const chunkBytes = getChunkDataBudget(chains[0]);
  const title = familyTitle(family);
  const answer = familyAnswer(family);
  const crumbs: Crumbs = [
    ["Home", "/"],
    ["Integrations", "/integrations"],
    [transport.name, familyPath(family)],
  ];

  const networks = {
    kind: "table" as const,
    header: ["Network", "Type", "Uploads", "Integration status"],
    rows: chains.map((chain) => [
      chain.name,
      chain.testnet ? "Testnet" : "Mainnet",
      CHAIN_STATUS_LABELS[chain.status],
      INTEGRATION_STATUS_LABELS[getIntegrationStatus(chain)],
    ]),
  };
  const facts = {
    kind: "table" as const,
    header: ["Detail", "Value"],
    rows: [
      ["How an anchor is written", transport.method],
      ["Largest message the SDK sends", `${count(FAMILY_PAYLOAD_BUDGET_BYTES[family])} bytes`],
      ["File bytes per chunk", chunkBytes === null ? "None. Anchoring only" : `${count(chunkBytes)} bytes`],
      ["SDK client", `\`@fileonchain/sdk/${transport.subpath}\``],
      ["Peer dependency", transport.peer ? `\`${transport.peer}\`` : "None"],
      ["Signer", transport.signer],
      ["Online settlement check", family === "evm" ? "Yes. The verifier decodes the anchor" : "Not yet. The verifier links to the explorer"],
    ],
  };
  const sizes = {
    kind: "table" as const,
    header: ["File size", "Chunks"],
    rows: SAMPLE_SIZES.map(({ label, bytes }) => [label, count(chunksFor(family, bytes) ?? 0)]),
  };

  return (
    <PageShell size="narrow" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "TechArticle",
            "@id": `${siteConfig.url}${familyPath(family)}#article`,
            headline: title,
            description: familyDescription(family),
            abstract: answer,
            author: { "@id": ORGANIZATION_ID },
            publisher: { "@id": ORGANIZATION_ID },
            isPartOf: { "@id": WEBSITE_ID },
            url: `${siteConfig.url}${familyPath(family)}`,
            inLanguage: "en",
          },
          breadcrumbList(crumbs),
        ]}
      />
      <Breadcrumbs items={crumbs} />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{title}</h1>
        <p className="mt-5 text-pretty text-lg leading-relaxed text-foreground/90">{answer}</p>
      </header>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Networks and status</h2>
        <PostBody blocks={[networks]} />
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">How an anchor is written</h2>
        <p className="mt-5 text-[15px] leading-relaxed text-foreground/90">{transport.how}</p>
        <PostBody blocks={[facts]} />
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Storing the file itself</h2>
        {chunkBytes === null ? (
          <p className="mt-5 text-[15px] leading-relaxed text-foreground/90">
            Not possible here. The message that wraps each chunk is already larger than one transaction can carry. Anchor
            the hash on this network and keep the file elsewhere.
          </p>
        ) : (
          <>
            <p className="mt-5 text-[15px] leading-relaxed text-foreground/90">
              Storage is optional, and the default is to record only the hash. If you do store the bytes, this is how many
              chunks a file needs. Anything stored this way is public and cannot be deleted.
            </p>
            <PostBody blocks={[sizes]} />
          </>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">What an anchor shows</h2>
        <p className="mt-5 text-[15px] leading-relaxed text-foreground/90">
          That a hash was recorded by the block&apos;s time. It does not show who made the file or whether its contents are
          true. An anchor on a second network is an independent record and not a check on the first.{" "}
          <Link
            href="/glossary/anchoring"
            className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:text-primary"
          >
            More on anchoring
          </Link>
          .
        </p>
      </section>
      <RelatedLinks links={RELATED} title="Read next" />
    </PageShell>
  );
}
