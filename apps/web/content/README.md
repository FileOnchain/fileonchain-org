# Content

| Folder | Published at | What it is |
| --- | --- | --- |
| `blog/` | `/blog/<slug>` | Dated articles. Rules in `blog/README.md` |
| `guides/` | `/guides/<slug>` | How to do one task, start to finish |
| `compare/` | `/compare/<slug>` | FileOnChain next to one other tool |
| `glossary/` | `/glossary/<slug>` | One term. Without a body, the term is listed on `/glossary` only |

Guides, comparisons, and glossary entries are maintained, not dated: edit
them in place and move `updated`. Adding a file is all it takes to publish
a page. The routes, indexes, sitemap, `llms.txt`, and `llms-full.txt` read
the folders at build time (`src/lib/learn/`), and `test/learn-content.test.ts`
checks every link, length, and duplicate.

## Frontmatter

```markdown
---
title: How to prove a file existed on a certain date
seo: Prove a File Existed on a Certain Date
description: Search snippet and link preview. 160 characters at most.
answer: The direct answer in two or three sentences. Shown first on the page.
updated: 2026-12-23
aliases: other names, comma separated (glossary)
related: /guides/other-page, /glossary/term
---
```

`title`, `description`, `answer`, and `updated` are required. The body uses
the same Markdown as the blog, tables included.

## Before adding a page

- **One question per page.** Search `.discoverability/intents.json` first. If
  a page already answers it, improve that page.
- **Say something specific.** A command that was run, a number from the chain
  registry, real verifier output. If the page would only restate another one
  with a noun swapped, do not add it.
- **Cite facts about other projects** to their own documentation, with the
  month they were read.
- **Follow the claims policy** in the root `CLAUDE.md`: evidence shows
  existence, integrity, signing keys, and timing. It never proves truth,
  authorship, or legal validity, and no network is described beyond its
  `integrationStatus`.
