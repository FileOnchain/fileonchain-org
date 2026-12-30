# Website discoverability: fileonchain.org

**Mode:** iterate, following the run of 2026-12-23

## Where the site stood
- Technical: all 70 sitemap URLs on production returned 200 with a unique title, a canonical, one H1, and JSON-LD that parses.
- Gaps: nothing in CI protected that. Three protocol features had code and no tool. Common checksum questions had no page. Blog posts linked to no other post, `/leaderboard` had no internal link, and `/upload-file` served about 150 words.

## What changed
| | Before | After |
| --- | --- | --- |
| URLs in the sitemap | 70 | 87 |
| Tools under `/tools` | 2 | 5, with an index |
| Guides | 6 | 9 |
| Comparisons | 6 | 8 |
| Glossary pages | 16 | 23 |
| Pages available as Markdown | 0 | 58 |
| Indexed pages with no internal link | 1 | 0 |

Also new: `/about`, page and breadcrumb markup on 12 top-level pages, and a CI check against a baseline.

## Checks
- Crawled the production build: 87 of 87 URLs return 200, no duplicate titles, descriptions, or intents, no broken links or heading anchors, no orphans.
- Drove each new tool in a browser. A separate implementation gave the same Merkle root, and the CID decoder matches the examples in the CID specification and the IPFS documentation.
- The CI check passed on the clean build and failed on a noindex, a 404, a changed canonical, a new Disallow rule, and broken JSON-LD.
- Not run: the Linux versions of the commands in the backup guide. The macOS versions were run.

## How we will know it worked
- Weeks: the 17 new URLs show as indexed. Months: impressions by `pageType`, `tool_use` events, and visits from AI assistants. No Search Console export was available, so every estimate is still unmeasured.
