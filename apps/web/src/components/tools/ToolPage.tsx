import * as React from "react";
import { PageShell } from "@/components/layout/PageShell";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import Breadcrumbs, { type Crumbs } from "@/components/learn/Breadcrumbs";
import RelatedLinks from "@/components/learn/RelatedLinks";
import type { BlogBlock } from "@/lib/blog/parse";
import type { RelatedLink } from "@/lib/learn/load";
import { siteConfig } from "@/lib/site";
import { ORGANIZATION_ID, breadcrumbList } from "@/lib/structured-data";

interface ToolPageProps {
  path: string;
  title: string;
  /** Meta description, repeated in the `WebApplication` node. */
  description: string;
  /** schema.org `applicationCategory`. */
  category: "SecurityApplication" | "UtilitiesApplication" | "DeveloperApplication";
  /** The direct answer or instruction under the title. */
  lede: string;
  /** The tool itself, and anything that belongs right under it. */
  children: React.ReactNode;
  body: BlogBlock[];
  related: readonly RelatedLink[];
}

/** One free browser tool: trail, title, the tool, how it works, onward links. */
const ToolPage = ({ path, title, description, category, lede, children, body, related }: ToolPageProps) => {
  const url = `${siteConfig.url}${path}`;
  const crumbs: Crumbs = [
    ["Home", "/"],
    ["Tools", "/tools"],
    [title, path],
  ];
  return (
    <PageShell size="narrow" padding="lg" atmosphere>
      <JsonLd
        data={[
          {
            "@type": "WebApplication",
            "@id": `${url}#app`,
            name: title,
            url,
            description,
            applicationCategory: category,
            operatingSystem: "Any (runs in a web browser)",
            browserRequirements: "Requires JavaScript",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            publisher: { "@id": ORGANIZATION_ID },
          },
          breadcrumbList(crumbs),
        ]}
      />
      <Breadcrumbs items={crumbs} />
      <header className="mb-8 mt-6">
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{title}</h1>
        <p className="mt-4 text-pretty text-lg leading-relaxed text-foreground/90">{lede}</p>
      </header>
      {children}
      <PostBody blocks={body} />
      <RelatedLinks links={related} title="Read next" />
    </PageShell>
  );
};

export default ToolPage;
