import type { Metadata } from "next";
import { CHAIN_FAMILIES, MAINNET_CHAINS, isChainActive } from "@fileonchain/sdk";
import { PageShell } from "@/components/layout/PageShell";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import Breadcrumbs, { type Crumbs } from "@/components/learn/Breadcrumbs";
import { parseBlocks } from "@/lib/blog/parse";
import { pageMetadata } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import { AUTHOR_ID, ORGANIZATION_ID, WEBSITE_ID, authorNode, breadcrumbList } from "@/lib/structured-data";

const DESCRIPTION =
  "What FileOnChain is, who builds it, how it is paid for, how this site is written and checked, and what the project does not claim. Open source under MIT.";

export const metadata: Metadata = pageMetadata({
  title: "About FileOnChain: Who, What, and Why",
  description: DESCRIPTION,
  path: "/about",
});

const CRUMBS: Crumbs = [
  ["Home", "/"],
  ["About", "/about"],
];

const OPEN_MAINNETS = new Intl.ListFormat("en").format(
  MAINNET_CHAINS.filter(isChainActive).map((chain) => chain.name),
);

const BODY = parseBlocks(`
## Four parts, kept separate

| Part | What it is |
| --- | --- |
| [Evidence Protocol](/protocol) | An open format for evidence about any file. It assumes nothing about AI or blockchains |
| [Agent Evidence Profile](/agent-evidence) | Rules for using that format to record AI agent runs |
| [FileOnChain Cloud](/cloud) | The paid, hosted service: API, dashboard, and server-side anchoring |
| Reference code | The SDKs, the verifier, and this website, all in one [public repository](${siteConfig.repo}) |

You can use the format and the verifier without the hosted service, and evidence stays checkable without us.

## Who builds it

FileOnChain is built by [Marc-Aurèle Besner](${siteConfig.author.github}), who also writes the articles on the [blog](/blog). The code is published under the [MIT License](${siteConfig.repo}/blob/main/LICENSE), and the first commit dates from November 2024.

## How it is paid for

FileOnChain Cloud charges account credits. If you anchor with your own wallet, you pay the network's transaction fee. There is no FileOnChain token.

## Where it runs today

Uploads are open on these mainnets: ${OPEN_MAINNETS}. The SDK holds adapters for ${CHAIN_FAMILIES.length} families of networks, and most are not open yet. The [integrations page](/integrations) gives the current status of each one, taken from the same registry the software uses.

## What we do not claim

- Evidence does not show that a statement is true. It shows that a key signed it.
- A key is not a person. The verifier reports a stated identity as unknown.
- A record on a blockchain is not legal proof by itself.
- Anchoring one file on several networks gives several independent records, not one combined proof.

## How this site is kept accurate

- Network names, limits, and statuses on the pages come from the software's own registry, not from separately written text.
- Verifier output and test results shown in the guides come from real runs.
- Facts about other projects link to that project's own documentation, with the month they were read.
- Guides, comparisons, and definitions show the date they were last updated. The [changelog](/changelog) lists what changed.

Found a mistake? [Tell us](/contact) or open an issue in the [repository](${siteConfig.repo}/issues).

## The name

It is written FileOnChain, one word with three capitals. You may also see "File On Chain" or "fileonchain". The website is fileonchain.org and the code lives in the [FileOnchain organization on GitHub](${siteConfig.socials.github}).
`);

/** Who is behind the site, in facts the repository can back. */
export default function AboutPage() {
  return (
    <PageShell size="narrow" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "AboutPage",
            "@id": `${siteConfig.url}/about#page`,
            name: "About FileOnChain",
            url: `${siteConfig.url}/about`,
            description: DESCRIPTION,
            isPartOf: { "@id": WEBSITE_ID },
            about: { "@id": ORGANIZATION_ID },
            mentions: { "@id": AUTHOR_ID },
          },
          authorNode(),
          breadcrumbList(CRUMBS),
        ]}
      />
      <Breadcrumbs items={CRUMBS} />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          About FileOnChain
        </h1>
        <p className="mt-5 text-pretty text-lg leading-relaxed text-foreground/90">
          FileOnChain is an open format and a set of tools for showing that a file existed, has not changed, and was
          signed by a certain key. Anyone can check the result on their own machine, without an account and without
          asking us.
        </p>
      </header>
      <PostBody blocks={BODY} />
    </PageShell>
  );
}
