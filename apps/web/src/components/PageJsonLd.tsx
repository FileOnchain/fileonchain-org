import JsonLd from "@/components/JsonLd";
import { PUBLIC_PAGES } from "@/lib/public-pages";
import { siteConfig } from "@/lib/site";
import { ORGANIZATION_ID, WEBSITE_ID, breadcrumbList } from "@/lib/structured-data";

interface PageJsonLdProps {
  /** A path listed in `lib/public-pages.ts`, which supplies name and summary. */
  path: string;
  type?: "WebPage" | "CollectionPage" | "ContactPage" | "TechArticle" | "Blog";
  /** Extra properties, such as the posts of a `Blog`. */
  extra?: Record<string, unknown>;
}

/**
 * Page node and breadcrumb for a top-level public page with no richer type
 * of its own. Throws on an unlisted path, so a page cannot claim to be
 * public in its markup and be missing from the sitemap.
 */
export default function PageJsonLd({ path, type = "WebPage", extra }: PageJsonLdProps) {
  const page = PUBLIC_PAGES.find((entry) => entry.path === path);
  if (!page) throw new Error(`PageJsonLd: ${path} is not in lib/public-pages.ts`);
  const url = `${siteConfig.url}${path}`;
  return (
    <JsonLd
      data={[
        {
          "@type": type,
          "@id": `${url}#page`,
          name: page.title,
          ...(type === "TechArticle" ? { headline: page.title, author: { "@id": ORGANIZATION_ID } } : {}),
          description: page.summary,
          url,
          inLanguage: "en",
          isPartOf: { "@id": WEBSITE_ID },
          publisher: { "@id": ORGANIZATION_ID },
          ...extra,
        },
        breadcrumbList([
          ["Home", "/"],
          [page.title, path],
        ]),
      ]}
    />
  );
}
