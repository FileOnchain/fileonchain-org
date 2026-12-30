# Discoverability roadmap: fileonchain.org

Updated 2026-12-23. Mode: run.

## Now
| # | Skill | Why (evidence) | Pages or fixes | Potential | Confidence | Effort | Risk | Status |
|---|-------|----------------|----------------|-----------|------------|--------|------|--------|
| 1 | metadata-optimization | 12 titles were one or two generic words ("Verify", "Documents"); 5 descriptions over 160 characters | 18 | 2 | 3 | 1 | none | PR open |
| 2 | how-to-pages | No page answered "how do I prove a file existed" or "how do I verify this" | 6 | 3 | 2 | 1 | low | PR open |
| 3 | comparison-pages | No page placed the project next to known tools | 6 | 3 | 2 | 1 | low, facts can age | PR open |
| 4 | glossary-pages | Protocol terms were defined only in the spec | 16 pages, 10 index-only | 2 | 2 | 1 | thin pages, gated on a body | PR open |
| 5 | entity-pages | 12 chain families in the registry, no page each | 3 indexed, 9 noindex | 2 | 2 | 1 | thin pages, gated on status | PR open |
| 6 | interactive-tools, calculator-generation | Hashing and chunk limits already existed in code | 2 | 3 | 2 | 2 | none | PR open |
| 7 | llms-txt, sitemap-optimization, internal-linking | New pages need to be reachable | all of the above | 2 | 3 | 1 | none | PR open |

## Next
| # | Skill | Why (evidence) | Pages or fixes | Potential | Confidence | Effort | Risk | Status |
|---|-------|----------------|----------------|-----------|------------|--------|------|--------|
| 8 | (packages) | `@fileonchain/*` returns 404 on npm; the site now shows from-repo commands, see `docs/deploy/npm-publishing.md` | 1 | 3 | 3 | 2 | none | blocked: owner publishes |
| 9 | discoverability-regression | Unit tests cover content; nothing checks rendered pages in CI | 1 workflow | 2 | 3 | 2 | none | todo |
| 10 | how-to-pages | MCP setup guide for Claude and Cursor, once `@fileonchain/mcp` installs from npm | 1 | 2 | 2 | 1 | none | blocked by 8 |

## Later and on a cadence
- Quarterly: re-read the sources cited on comparison pages and move `updated`.
- Monthly, once exports exist: `content-gap-analysis`, `content-decay`, `keyword-cannibalization`.

## Not applicable
| Skill | Why not |
|-------|---------|
| location-pages, international-seo | English only, nothing depends on location |
| video-seo, image-seo | No video, and images are not how people look for this |
| statistics-pages, original-research | No dataset large enough to support a claim yet |
| listicle-pages, audience-pages | Would restate the guides and comparisons |

## Needs your decision
- Publish the npm packages, or change the install commands on the site.
- Submit the sitemap in Search Console and Bing Webmaster Tools.
- AI training crawlers are allowed today. This run left that unchanged.
