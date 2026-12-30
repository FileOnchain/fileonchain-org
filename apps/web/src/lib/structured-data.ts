import { siteConfig } from "@/lib/site";

/**
 * Shared schema.org vocabulary. The root layout emits the Organization and
 * WebSite nodes once; page-level JSON-LD links to them by `@id` instead of
 * repeating them, so search engines and answer engines resolve every page
 * to the same publisher entity.
 */
export const ORGANIZATION_ID = `${siteConfig.url}/#organization`;
export const WEBSITE_ID = `${siteConfig.url}/#website`;
/** The `DefinedTermSet` emitted by `/glossary`; each term page points back to it. */
export const GLOSSARY_ID = `${siteConfig.url}/glossary#terms`;

/** The maintainer who signs the blog; described in full on `/about`. */
export const AUTHOR_ID = `${siteConfig.url}/about#author`;

export type JsonLdNode = Record<string, unknown>;

/** `Person` for the maintainer, with the profiles the footer already links. */
export const authorNode = (): JsonLdNode => ({
  "@type": "Person",
  "@id": AUTHOR_ID,
  name: siteConfig.author.name,
  url: `${siteConfig.url}/about`,
  sameAs: [siteConfig.author.github, siteConfig.author.linkedin, siteConfig.author.twitter],
});

/** `BreadcrumbList` from `[name, path]` pairs, root first. */
export function breadcrumbList(items: readonly (readonly [name: string, path: string])[]): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: `${siteConfig.url}${path}`,
    })),
  };
}

/**
 * Serialize for a `<script type="application/ld+json">` body. `<` is
 * escaped so text taken from content (a title, a description) can never
 * close the script element early.
 */
export function serializeJsonLd(data: JsonLdNode | JsonLdNode[]): string {
  const body = Array.isArray(data)
    ? { "@context": "https://schema.org", "@graph": data }
    : { "@context": "https://schema.org", ...data };
  return JSON.stringify(body).replace(/</g, "\\u003c");
}
