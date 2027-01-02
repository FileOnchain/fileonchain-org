# Discoverability roadmap: fileonchain.org

Updated 2026-12-30. Mode: iterate.

## Shipped 2026-12-23
| # | Skill | Why (evidence) | Pages or fixes | Potential | Confidence | Effort | Risk | Status |
|---|-------|----------------|----------------|-----------|------------|--------|------|--------|
| 1 | metadata-optimization | 12 titles were one or two generic words ("Verify", "Documents"); 5 descriptions over 160 characters | 18 | 2 | 3 | 1 | none | done (#568) |
| 2 | how-to-pages | No page answered "how do I prove a file existed" or "how do I verify this" | 6 | 3 | 2 | 1 | low | done (#568) |
| 3 | comparison-pages | No page placed the project next to known tools | 6 | 3 | 2 | 1 | low, facts can age | done (#568) |
| 4 | glossary-pages | Protocol terms were defined only in the spec | 16 pages, 10 index-only | 2 | 2 | 1 | thin pages, gated on a body | done (#568) |
| 5 | entity-pages | 12 chain families in the registry, no page each | 3 indexed, 9 noindex | 2 | 2 | 1 | thin pages, gated on status | done (#568) |
| 6 | interactive-tools, calculator-generation | Hashing and chunk limits already existed in code | 2 | 3 | 2 | 2 | none | done (#568) |
| 7 | llms-txt, sitemap-optimization, internal-linking | New pages need to be reachable | all of the above | 2 | 3 | 1 | none | done (#568) |

## Now
| # | Skill | Why (evidence) | Pages or fixes | Potential | Confidence | Effort | Risk | Status |
|---|-------|----------------|----------------|-----------|------------|--------|------|--------|
| 11 | discoverability-regression | 70 of 70 live pages healthy, and nothing in CI keeps them so | 1 workflow, baseline | 2 | 3 | 1 | baseline needs refreshing | PR open |
| 12 | interactive-tools, converter-generation | Merkle, canonical JSON, and CID code already in the repo | 3 tools, 1 index | 3 | 2 | 1 | none | PR open |
| 13 | troubleshooting-pages, how-to-pages, decision-trees | No page for a failed checksum, a backup check, or choosing hash vs signature vs timestamp | 3 | 3 | 2 | 1 | low | PR open |
| 14 | comparison-pages | Arweave and GitHub attestations were not covered | 2 | 2 | 2 | 1 | facts can age | PR open |
| 15 | glossary-pages | Standard terms used on the site with no definition | 7 | 2 | 2 | 1 | low | PR open |
| 16 | trust-signals, entity-disambiguation | No page said who builds the project | 1 | 2 | 2 | 1 | none | PR open |
| 17 | machine-readable-content | Agents had to parse HTML or load the full text file | 58 Markdown versions | 2 | 2 | 1 | duplicates, handled by a canonical header | PR open |
| 18 | related-content, structured-data | Posts linked to no other post, 12 top-level pages had no page node | 18 posts, 12 pages | 2 | 3 | 1 | none | PR open |
| 19 | api-discoverability | `/api/v1` has no OpenAPI description for agents or integrators | 1 file, 1 page | 2 | 2 | 2 | must match the routes | PR open |

## Next
| # | Skill | Why (evidence) | Pages or fixes | Potential | Confidence | Effort | Risk | Status |
|---|-------|----------------|----------------|-----------|------------|--------|------|--------|
| 8 | (packages) | `@fileonchain/*` returned 404 on npm. 0.1.0 is published and the site shows the npm commands, see `docs/deploy/npm-publishing.md` | 1 | 3 | 3 | 2 | none | PR open |
| 10 | how-to-pages | MCP setup guide for Claude and Cursor. The server runs with `npx -y @fileonchain/mcp` | 1 | 2 | 2 | 1 | none | todo |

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
