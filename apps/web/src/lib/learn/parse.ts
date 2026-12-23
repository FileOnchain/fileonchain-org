import {
  countBlockWords,
  isValidPostSlug,
  parseBlocks,
  splitFrontmatter,
  type BlogBlock,
} from "@/lib/blog/parse";

/**
 * Parser for the evergreen content collections: `content/guides`,
 * `content/compare`, and `content/glossary`, one Markdown file per page.
 * Bodies use the blog's Markdown grammar; the frontmatter differs because
 * these pages are maintained rather than dated (`content/README.md`
 * documents it for authors). Pure, so the pages, the sitemap, `llms.txt`,
 * and the tests share one reading of a file.
 */

export const LEARN_KINDS = ["guides", "compare", "glossary"] as const;
export type LearnKind = (typeof LEARN_KINDS)[number];

export interface LearnDoc {
  kind: LearnKind;
  /** URL segment, from the file name. */
  slug: string;
  /** Site path: `/<kind>/<slug>`, or the index anchor for an index-only term. */
  path: string;
  /** The page's `h1`; for a glossary entry, the term. */
  title: string;
  /** Search-result title when it should differ from the `h1`. */
  seoTitle: string;
  /** Search snippet and link preview, 160 characters at most. */
  description: string;
  /** The direct answer, shown first and quoted as is by answer engines. */
  answer: string;
  /** Last meaningful revision, `YYYY-MM-DD`. */
  updated: string;
  /** Other names for a glossary term. */
  aliases: string[];
  /** Site paths of related pages, in display order. */
  related: string[];
  /**
   * `false` for a glossary term with nothing to add beyond its definition:
   * it is listed on the index and gets no page of its own.
   */
  hasPage: boolean;
  blocks: BlogBlock[];
  readingMinutes: number;
}

export const DESCRIPTION_MAX = 160;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const listField = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

/** Parse one file. Throws, naming the file, on invalid frontmatter. */
export const parseLearnDoc = (kind: LearnKind, slug: string, source: string): LearnDoc => {
  const fail = (message: string): never => {
    throw new Error(`content/${kind}/${slug}.md: ${message}`);
  };
  if (!isValidPostSlug(slug)) fail("file names must be lowercase words joined by hyphens");
  const { fields, body } = splitFrontmatter(source);
  const required = (key: string): string => fields[key]?.trim() || fail(`frontmatter needs ${key}`);

  const title = required("title");
  const description = required("description");
  if (description.length > DESCRIPTION_MAX) {
    fail(`description is ${description.length} characters; the maximum is ${DESCRIPTION_MAX}`);
  }
  const answer = required("answer");
  const updated = required("updated");
  if (!ISO_DATE.test(updated)) fail("frontmatter updated must be YYYY-MM-DD");

  const blocks = parseBlocks(body);
  // A page has to carry more than the definition the index already shows.
  const hasPage = kind !== "glossary" || blocks.length > 0;
  const words = countBlockWords(blocks) + answer.split(/\s+/).length;
  return {
    kind,
    slug,
    path: hasPage ? `/${kind}/${slug}` : `/${kind}#${slug}`,
    title,
    seoTitle: fields.seo?.trim() || title,
    description,
    answer,
    updated,
    aliases: listField(fields.aliases),
    related: listField(fields.related),
    hasPage,
    blocks,
    readingMinutes: Math.max(1, Math.ceil(words / 220)),
  };
};

/** Everything a reader sees in a block, as plain text with Markdown markers. */
export const blockText = (block: BlogBlock): string => {
  switch (block.kind) {
    case "heading":
    case "paragraph":
      return block.text;
    case "list":
      return block.items.join("\n");
    case "quote":
      return block.paragraphs.join("\n");
    case "table":
      return [block.header, ...block.rows].flat().join("\n");
    default:
      return "";
  }
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Glossary terms a text uses, in order of first mention. Matches whole
 * words, case-insensitively, by term name or alias.
 */
export const termsMentioned = (text: string, terms: readonly LearnDoc[], limit = 6): LearnDoc[] =>
  terms
    .map((term) => {
      const names = [term.title, ...term.aliases].map(escapeRegExp).join("|");
      return { term, at: text.search(new RegExp(`(?<![\\w-])(?:${names})s?(?![\\w-])`, "i")) };
    })
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, limit)
    .map(({ term }) => term);
