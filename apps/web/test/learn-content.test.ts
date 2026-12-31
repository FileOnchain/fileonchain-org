import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHAIN_FAMILIES, getChainsByFamily, getChunkDataBudget, isChainActive } from "@fileonchain/sdk";
import { loadPosts } from "@/lib/blog/load";
import { tokenizeInline } from "@/lib/blog/parse";
import { loadAllLearnDocs, loadLearnDocs, resolveRelated } from "@/lib/learn/load";
import { DESCRIPTION_MAX, blockText, parseLearnDoc, termsMentioned } from "@/lib/learn/parse";
import { readNext } from "@/lib/blog/related";
import { loadMarkdownPages } from "@/lib/markdown";
import { buildLlmsFullTxt, buildLlmsTxt } from "@/lib/llms";
import {
  chunksFor,
  familyDescription,
  familyPath,
  familyTitle,
  isFamilyIndexable,
} from "@/lib/networks/pages";
import { PUBLIC_PAGES } from "@/lib/public-pages";
import sitemap from "@/app/sitemap";
import { siteConfig } from "@/lib/site";

/**
 * Guards the discoverability surface: every page answers one question,
 * every link lands, and the numbers quoted in prose match the SDK.
 */

/** Title-tag room left after the " · FileOnChain" suffix. */
const TITLE_MAX = 46;

/** Static routes, from the `page.tsx` files on disk. */
const appRoutes = (): Set<string> => {
  const root = path.resolve(__dirname, "../src/app");
  const routes = readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((file) => path.basename(file) === "page.tsx")
    .map((file) => `/${path.dirname(file)}`.replace(/\/\.$/, "/"));
  return new Set(routes.filter((route) => !route.includes("[")));
};

const linksIn = (text: string): string[] =>
  tokenizeInline(text).flatMap((token) => (token.kind === "link" ? [token.href] : []));

const duplicates = (values: string[]): string[] => values.filter((value, i) => values.indexOf(value) !== i);

describe("guides, comparisons, and glossary", () => {
  it("resolves every internal link, including related pages and heading anchors", async () => {
    const docs = await loadAllLearnDocs();
    const posts = await loadPosts();
    const pages = new Map<string, Set<string>>();
    for (const route of appRoutes()) pages.set(route, new Set());
    for (const family of CHAIN_FAMILIES) pages.set(familyPath(family), new Set());
    for (const doc of [...docs.filter((d) => d.hasPage), ...posts.map((p) => ({ ...p, path: `/blog/${p.slug}` }))]) {
      pages.set(doc.path, new Set(doc.blocks.flatMap((b) => (b.kind === "heading" ? [b.id] : []))));
    }

    const broken: string[] = [];
    for (const doc of docs) {
      await resolveRelated(doc);
      expect(doc.related).not.toContain(doc.path);
      for (const href of [doc.answer, ...doc.blocks.map(blockText)].flatMap(linksIn)) {
        if (!href.startsWith("/")) continue;
        const [route, anchor] = href.split("#");
        const anchors = pages.get(route);
        if (!anchors || (anchor && anchors.size > 0 && !anchors.has(anchor))) broken.push(`${doc.path} -> ${href}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("gives every page a unique title and description that fit a search result", async () => {
    const pages = [
      ...(await loadAllLearnDocs())
        .filter((doc) => doc.hasPage)
        .map((doc) => ({ path: doc.path, title: doc.seoTitle, description: doc.description })),
      ...CHAIN_FAMILIES.map((family) => ({
        path: familyPath(family),
        title: familyTitle(family),
        description: familyDescription(family),
      })),
    ];
    expect(duplicates(pages.map((p) => p.title.toLowerCase()))).toEqual([]);
    expect(duplicates(pages.map((p) => p.description))).toEqual([]);
    expect(pages.filter((p) => p.title.length > TITLE_MAX).map((p) => p.path)).toEqual([]);
    expect(pages.filter((p) => p.description.length > DESCRIPTION_MAX).map((p) => p.path)).toEqual([]);
  });

  it("links onward from every page and never defines a term twice", async () => {
    const docs = await loadAllLearnDocs();
    expect(docs.filter((doc) => doc.hasPage && doc.related.length < 3).map((doc) => doc.path)).toEqual([]);
    const names = (await loadLearnDocs("glossary")).flatMap((term) => [term.title, ...term.aliases]);
    expect(duplicates(names.map((name) => name.toLowerCase()))).toEqual([]);
  });

  it("rejects a description that search results would cut off", () => {
    const source = `---\ntitle: T\ndescription: ${"x".repeat(DESCRIPTION_MAX + 1)}\nanswer: A\nupdated: 2026-01-01\n---\n`;
    expect(() => parseLearnDoc("guides", "too-long", source)).toThrow(/161 characters/);
  });

  it("matches terms as whole words, plurals included", async () => {
    const cid = (await loadLearnDocs("glossary")).filter((term) => term.slug === "cid");
    expect(termsMentioned("Look up two CIDs", cid)).toHaveLength(1);
    expect(termsMentioned("We decided", cid)).toHaveLength(0);
  });
});

describe("network numbers", () => {
  it("quotes the SDK's chunk limits in the storage guide", async () => {
    const guide = (await loadLearnDocs("guides")).find((doc) => doc.slug === "store-a-file-on-chain");
    const table = guide?.blocks.find((b) => b.kind === "table" && b.header[0] === "Network family");
    if (table?.kind !== "table") throw new Error("the guide lost its limits table");
    const quoted = table.rows
      .filter((row) => /^\d/.test(row[1]))
      .map((row) => row.slice(1).map((cell) => Number(cell.replace(/,/g, ""))));
    const actual = CHAIN_FAMILIES.map((family) => [
      getChunkDataBudget(getChainsByFamily(family)[0]),
      chunksFor(family, 1024 * 1024),
    ]).filter(([budget]) => budget !== null);
    const sort = (rows: (number | null)[][]) => [...rows].sort((a, b) => Number(b[0]) - Number(a[0]));
    expect(sort(quoted)).toEqual(sort(actual));
  });

  it("indexes a family page only while one of its networks is open", () => {
    for (const family of CHAIN_FAMILIES) {
      expect(isFamilyIndexable(family)).toBe(getChainsByFamily(family).some(isChainActive));
    }
  });
});

describe("blog posts", () => {
  it("each lead to four other pages that exist", async () => {
    const [posts, docs] = [await loadPosts(), await loadAllLearnDocs()];
    const known = new Set([...posts.map((p) => `/blog/${p.slug}`), ...docs.filter((d) => d.hasPage).map((d) => d.path)]);
    for (const post of posts) {
      const links = readNext(post, posts, docs).map((link) => link.href);
      expect(new Set(links).size).toBe(4);
      expect(links).not.toContain(`/blog/${post.slug}`);
      expect(links.filter((href) => !known.has(href))).toEqual([]);
    }
  });
});

describe("sitemap and llms.txt", () => {
  it("lists every indexable page once, and no closed family", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(duplicates(urls)).toEqual([]);
    const expected = [
      ...PUBLIC_PAGES.map((page) => page.path),
      ...(await loadAllLearnDocs()).filter((doc) => doc.hasPage).map((doc) => doc.path),
      ...CHAIN_FAMILIES.filter(isFamilyIndexable).map(familyPath),
    ];
    for (const route of expected) expect(urls).toContain(`${siteConfig.url}${route}`);
    for (const family of CHAIN_FAMILIES.filter((f) => !isFamilyIndexable(f))) {
      expect(urls).not.toContain(`${siteConfig.url}${familyPath(family)}`);
    }
  });

  it("serves every article, guide, comparison, and term as Markdown with absolute links", async () => {
    const pages = await loadMarkdownPages();
    const expected = [
      ...(await loadAllLearnDocs()).filter((doc) => doc.hasPage).map((doc) => doc.path),
      ...(await loadPosts()).filter((post) => !post.draft).map((post) => `/blog/${post.slug}`),
    ];
    expect(pages.map((page) => page.path).sort()).toEqual(expected.sort());
    for (const { path: route, markdown } of pages) {
      expect(markdown).toContain(`URL: ${siteConfig.url}${route}`);
      expect(markdown).not.toMatch(/\]\(\/(?!\/)/);
    }
  });

  it("carries the guides and comparisons, with absolute links in the full text", async () => {
    const [short, full] = [await buildLlmsTxt(), await buildLlmsFullTxt()];
    for (const doc of (await loadAllLearnDocs()).filter((d) => d.kind !== "glossary")) {
      expect(short).toContain(`${siteConfig.url}${doc.path}`);
      expect(full).toContain(`# ${doc.title}`);
    }
    expect(full.split("# Glossary")[0]).not.toMatch(/\]\(\/(?!\/)/);
  });
});
