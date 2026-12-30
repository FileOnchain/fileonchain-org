import * as React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/PageShell";
import JsonLd from "@/components/JsonLd";
import PostBody from "@/components/blog/PostBody";
import Breadcrumbs, { type Crumbs } from "@/components/learn/Breadcrumbs";
import RelatedLinks from "@/components/learn/RelatedLinks";
import TermLinks from "@/components/learn/TermLinks";
import { loadLearnDoc, loadLearnDocs, resolveRelated } from "@/lib/learn/load";
import { blockText, termsMentioned, type LearnDoc, type LearnKind } from "@/lib/learn/parse";
import { pageMetadata, pageOgImageUrl } from "@/lib/seo";
import { siteConfig } from "@/lib/site";
import {
  GLOSSARY_ID,
  ORGANIZATION_ID,
  WEBSITE_ID,
  breadcrumbList,
  type JsonLdNode,
} from "@/lib/structured-data";

const KIND_LABELS: Record<LearnKind, string> = {
  guides: "Guides",
  compare: "Comparisons",
  glossary: "Glossary",
};

/** `generateStaticParams` for a collection's `[slug]` route. */
export const learnStaticParams = async (kind: LearnKind): Promise<{ slug: string }[]> =>
  (await loadLearnDocs(kind)).filter((doc) => doc.hasPage).map(({ slug }) => ({ slug }));

/** `generateMetadata` for a collection's `[slug]` route. */
export const learnMetadata = async (kind: LearnKind, slug: string): Promise<Metadata> => {
  const doc = await loadLearnDoc(kind, slug);
  if (!doc) return {};
  const base = pageMetadata({
    title: doc.seoTitle,
    description: doc.description,
    path: doc.path,
    ogType: "article",
  });
  return {
    ...base,
    alternates: { ...base.alternates, types: { "text/markdown": `${doc.path}.md` } },
    openGraph: { ...base.openGraph, type: "article", modifiedTime: doc.updated },
  };
};

const jsonLdFor = (doc: LearnDoc, crumbs: Crumbs): JsonLdNode[] => {
  const url = `${siteConfig.url}${doc.path}`;
  if (doc.kind === "glossary") {
    return [
      {
        "@type": "DefinedTerm",
        "@id": `${url}#term`,
        name: doc.title,
        description: doc.answer,
        ...(doc.aliases.length ? { alternateName: doc.aliases } : {}),
        inDefinedTermSet: { "@id": GLOSSARY_ID },
        url,
      },
      breadcrumbList(crumbs),
    ];
  }
  return [
    {
      "@type": doc.kind === "guides" ? "TechArticle" : "Article",
      "@id": `${url}#article`,
      headline: doc.title,
      description: doc.description,
      abstract: doc.answer,
      dateModified: doc.updated,
      author: { "@id": ORGANIZATION_ID },
      publisher: { "@id": ORGANIZATION_ID },
      isPartOf: { "@id": WEBSITE_ID },
      image: pageOgImageUrl(doc.seoTitle, doc.description),
      inLanguage: "en",
      mainEntityOfPage: url,
      url,
    },
    breadcrumbList(crumbs),
  ];
};

const formatDate = (isoDate: string): string =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/**
 * One guide, comparison, or definition: trail, title, the direct answer,
 * then the body. The answer comes first so a reader who lands cold, or an
 * engine quoting the page, gets it without the rest.
 */
export const LearnArticle = async ({ kind, slug }: { kind: LearnKind; slug: string }) => {
  const doc = await loadLearnDoc(kind, slug);
  if (!doc) notFound();

  const related = await resolveRelated(doc);
  const linked = new Set([doc.path, ...doc.related]);
  const terms = termsMentioned(
    [doc.answer, ...doc.blocks.map(blockText)].join("\n"),
    (await loadLearnDocs("glossary")).filter((term) => term.hasPage && !linked.has(term.path)),
  );
  const crumbs: Crumbs = [
    ["Home", "/"],
    [KIND_LABELS[kind], `/${kind}`],
    [doc.title, doc.path],
  ];

  return (
    <PageShell size="narrow" padding="lg" atmosphere>
      <JsonLd data={jsonLdFor(doc, crumbs)} />
      <article>
        <Breadcrumbs items={crumbs} />
        <header className="mt-6 border-b border-border pb-8">
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {doc.title}
          </h1>
          {doc.aliases.length > 0 ? (
            <p className="mt-2 text-sm text-muted">Also called: {doc.aliases.join(", ")}</p>
          ) : null}
          <p className="mt-5 text-pretty text-lg leading-relaxed text-foreground/90">{doc.answer}</p>
          <p className="mt-5 font-mono text-xs text-muted">
            Updated <time dateTime={doc.updated}>{formatDate(doc.updated)}</time> · {doc.readingMinutes} min read
          </p>
        </header>
        <PostBody blocks={doc.blocks} />
      </article>
      <TermLinks terms={terms} />
      <RelatedLinks links={related} title="Read next" />
    </PageShell>
  );
};
