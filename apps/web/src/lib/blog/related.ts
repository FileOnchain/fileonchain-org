import type { BlogPost } from "@/lib/blog/parse";
import type { LearnDoc } from "@/lib/learn/parse";
import { blockText, termsMentioned } from "@/lib/learn/parse";

export interface ReadNextLink {
  href: string;
  title: string;
  description: string;
}

/** Pages offered under a post: guides that cite it first, then other posts. */
const MAX_LINKS = 4;
const MAX_DOCS = 2;

const textOf = (post: BlogPost): string => [post.title, ...post.blocks.map(blockText)].join("\n");

/**
 * What to read after a post. Guides, comparisons, and definitions that name
 * the post in their own `related` list link back to it; the rest are the
 * posts that share the most glossary terms. A term most posts use says
 * little about what a post covers, so rarer terms weigh more.
 */
export const readNext = (
  post: BlogPost,
  posts: readonly BlogPost[],
  docs: readonly LearnDoc[],
): ReadNextLink[] => {
  const path = `/blog/${post.slug}`;
  const citing = docs
    .filter((doc) => doc.hasPage && doc.related.includes(path))
    .sort((a, b) => Number(a.kind === "glossary") - Number(b.kind === "glossary"))
    .slice(0, MAX_DOCS)
    .map((doc) => ({ href: doc.path, title: doc.title, description: doc.answer }));

  const glossary = docs.filter((doc) => doc.kind === "glossary");
  const termsOf = new Map(
    posts.map((p) => [p.slug, new Set(termsMentioned(textOf(p), glossary, glossary.length).map((t) => t.slug))]),
  );
  const weight = (term: string): number =>
    Math.log(posts.length / [...termsOf.values()].filter((terms) => terms.has(term)).length);
  const own = termsOf.get(post.slug) ?? new Set<string>();

  const siblings = posts
    .filter((other) => other.slug !== post.slug && !other.draft)
    .map((other) => ({
      other,
      score: [...own].filter((t) => termsOf.get(other.slug)?.has(t)).reduce((sum, t) => sum + weight(t), 0),
    }))
    .sort((a, b) => b.score - a.score || a.other.slug.localeCompare(b.other.slug))
    .slice(0, MAX_LINKS - citing.length)
    .map(({ other }) => ({ href: `/blog/${other.slug}`, title: other.title, description: other.description }));

  return [...citing, ...siblings];
};
