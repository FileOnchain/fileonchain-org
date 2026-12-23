import type { MetadataRoute } from "next";
import { ACTIVE_FAMILIES } from "@fileonchain/sdk";
import { loadPosts } from "@/lib/blog/load";
import { loadChangelog } from "@/lib/changelog/load";
import { loadAllLearnDocs } from "@/lib/learn/load";
import { familyPath } from "@/lib/networks/pages";
import { PUBLIC_PAGES } from "@/lib/public-pages";
import { siteConfig } from "@/lib/site";

const dayToDate = (day: string): Date => new Date(`${day}T00:00:00Z`);

/**
 * Sitemap for the public pages (`lib/public-pages.ts`, shared with
 * `llms.txt`), every published blog post, every guide, comparison, and
 * glossary page, and the network families open for uploads.
 *
 * `lastmod` is only emitted where the repo holds a real date: blog posts
 * and evergreen pages (frontmatter), their indexes (newest entry), and the
 * changelog (newest dated release). Stamping every URL with the build time made the field
 * meaningless, and search engines ignore a `lastmod` they learn not to trust.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = (await loadPosts()).filter((post) => !post.draft);
  const newestPost = posts
    .map((post) => post.updated ?? post.date)
    .sort()
    .at(-1);
  const newestRelease = (await loadChangelog()).releases
    .map((release) => release.date)
    .filter((date): date is string => date !== null)
    .sort()
    .at(-1);

  const learnDocs = await loadAllLearnDocs();
  const newestIn = (kind: string) =>
    learnDocs
      .filter((doc) => doc.kind === kind)
      .map((doc) => doc.updated)
      .sort()
      .at(-1);

  const knownDates: Record<string, string | undefined> = {
    "/guides": newestIn("guides"),
    "/compare": newestIn("compare"),
    "/glossary": newestIn("glossary"),
    "/blog": newestPost,
    "/changelog": newestRelease,
  };

  const pages: MetadataRoute.Sitemap = PUBLIC_PAGES.map(({ path, priority, changeFrequency }) => {
    const day = knownDates[path];
    return {
      url: `${siteConfig.url}${path}`,
      ...(day ? { lastModified: dayToDate(day) } : {}),
      changeFrequency,
      priority,
    };
  });

  const postEntries: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${siteConfig.url}/blog/${post.slug}`,
    lastModified: dayToDate(post.updated ?? post.date),
    changeFrequency: "yearly",
    priority: 0.5,
  }));

  const learnEntries: MetadataRoute.Sitemap = learnDocs
    .filter((doc) => doc.hasPage)
    .map((doc) => ({
      url: `${siteConfig.url}${doc.path}`,
      lastModified: dayToDate(doc.updated),
      changeFrequency: "monthly",
      priority: doc.kind === "glossary" ? 0.5 : 0.7,
    }));

  const familyEntries: MetadataRoute.Sitemap = ACTIVE_FAMILIES.map((family) => ({
    url: `${siteConfig.url}${familyPath(family)}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [...pages, ...learnEntries, ...familyEntries, ...postEntries];
}
