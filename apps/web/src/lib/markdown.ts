import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { BLOG_DIR, loadPosts } from "@/lib/blog/load";
import { splitFrontmatter } from "@/lib/blog/parse";
import { loadAllLearnDocs, loadLearnBody } from "@/lib/learn/load";
import { siteConfig } from "@/lib/site";

/**
 * Plain Markdown versions of the content pages, served at the page's own
 * address plus `.md` (`next.config.ts` rewrites it to `/md/<kind>/<slug>`).
 * `llms-full.txt` is built from the same text, so an agent reading one page
 * and an agent reading the whole site see the same words.
 */
export const absoluteLinks = (markdown: string): string =>
  markdown.replace(/\]\(\/(?!\/)/g, `](${siteConfig.url}/`);

export interface MarkdownPage {
  /** Site path of the HTML page, e.g. `/guides/store-a-file-on-chain`. */
  path: string;
  markdown: string;
}

const page = (route: string, title: string, meta: string, lead: string, body: string): MarkdownPage => ({
  path: route,
  markdown: [
    `# ${title}`,
    "",
    `URL: ${siteConfig.url}${route} · ${meta}`,
    "",
    `> ${lead}`,
    "",
    absoluteLinks(body),
    "",
  ].join("\n"),
});

export const loadLearnMarkdown = async (): Promise<MarkdownPage[]> =>
  Promise.all(
    (await loadAllLearnDocs())
      .filter((doc) => doc.hasPage)
      .map(async (doc) =>
        page(doc.path, doc.title, `Updated ${doc.updated}`, doc.answer, await loadLearnBody(doc)),
      ),
  );

export const loadPostMarkdown = async (): Promise<MarkdownPage[]> =>
  Promise.all(
    (await loadPosts())
      .filter((post) => !post.draft)
      .map(async (post) => {
        const source = await readFile(path.join(BLOG_DIR, `${post.slug}.md`), "utf8");
        const updated = post.updated ? ` · Updated ${post.updated}` : "";
        return page(
          `/blog/${post.slug}`,
          post.title,
          `Published ${post.date}${updated} · ${post.author}`,
          post.description,
          splitFrontmatter(source).body.trim(),
        );
      }),
  );

export const loadMarkdownPages = async (): Promise<MarkdownPage[]> =>
  (await Promise.all([loadLearnMarkdown(), loadPostMarkdown()])).flat();
