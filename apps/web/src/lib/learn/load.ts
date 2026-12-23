import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { loadPosts } from "@/lib/blog/load";
import { splitFrontmatter } from "@/lib/blog/parse";
import { LEARN_KINDS, parseLearnDoc, type LearnDoc, type LearnKind } from "@/lib/learn/parse";
import { familyDescription, familyPath, familyTitle, isFamily } from "@/lib/networks/pages";
import { PUBLIC_PAGES } from "@/lib/public-pages";

/**
 * Reads the evergreen collections from `apps/web/content/<kind>/*.md` at
 * build time. `outputFileTracingIncludes` in `next.config.ts` keeps the
 * folders reachable from the server functions.
 */
const CONTENT_DIR = path.resolve(process.cwd(), "content");

const compareTitles = (a: LearnDoc, b: LearnDoc): number =>
  a.title.localeCompare(b.title, "en", { sensitivity: "base" });

export const loadLearnDocs = async (kind: LearnKind): Promise<LearnDoc[]> => {
  const dir = path.join(CONTENT_DIR, kind);
  const names = (await readdir(dir)).filter((name) => name.endsWith(".md") && !name.startsWith("_"));
  const docs = await Promise.all(
    names.map(async (name) =>
      parseLearnDoc(kind, name.slice(0, -".md".length), await readFile(path.join(dir, name), "utf8")),
    ),
  );
  return docs.sort(compareTitles);
};

export const loadAllLearnDocs = async (): Promise<LearnDoc[]> =>
  (await Promise.all(LEARN_KINDS.map(loadLearnDocs))).flat();

/** A page of its own; an index-only glossary term resolves to `null`. */
export const loadLearnDoc = async (kind: LearnKind, slug: string): Promise<LearnDoc | null> =>
  (await loadLearnDocs(kind)).find((doc) => doc.slug === slug && doc.hasPage) ?? null;

/** The Markdown body as authored, for `llms-full.txt`. */
export const loadLearnBody = async ({ kind, slug }: LearnDoc): Promise<string> =>
  splitFrontmatter(await readFile(path.join(CONTENT_DIR, kind, `${slug}.md`), "utf8")).body.trim();

export interface RelatedLink {
  href: string;
  title: string;
  description: string;
}

/** Resolve `related` paths to titles. Throws on a path that has no page. */
export const resolveRelated = async (doc: LearnDoc): Promise<RelatedLink[]> => {
  const docs = await loadAllLearnDocs();
  const posts = (await loadPosts()).filter((post) => !post.draft);
  return doc.related.map((href) => {
    const page = PUBLIC_PAGES.find((p) => p.path === href);
    if (page) return { href, title: page.title, description: page.summary };
    const other = docs.find((d) => d.path === href);
    if (other) return { href, title: other.title, description: other.answer };
    const post = posts.find((p) => `/blog/${p.slug}` === href);
    if (post) return { href, title: post.title, description: post.description };
    const family = href.split("/").at(-1) ?? "";
    if (isFamily(family) && href === familyPath(family)) {
      return { href, title: familyTitle(family), description: familyDescription(family) };
    }
    throw new Error(`content/${doc.kind}/${doc.slug}.md: related page ${href} does not exist`);
  });
};
