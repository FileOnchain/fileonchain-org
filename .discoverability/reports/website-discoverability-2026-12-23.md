# Website discoverability: fileonchain.org

**Stack:** Next.js App Router (prerendered)  **Data:** 12 chain families, 15 articles, 2 specifications  **Mode:** run

## Where the site stood
- Technical: sound. Server-rendered, canonicals, sitemap, robots, JSON-LD, and llms.txt were in place.
- Content: 31 URLs in the sitemap. Product pages and protocol articles, but nothing for someone with a task or comparing tools.
- Titles: many were a single generic word.

## What changed
| | Before | After |
| --- | --- | --- |
| URLs in the sitemap | 31 | 67 |
| How-to guides | 0 | 6 |
| Comparisons | 0 | 6 |
| Glossary | 0 | 26 terms, 16 with a page |
| Network pages | 0 | 12, 3 indexed |
| Free tools | `/verify`, `/explorer` | plus a file hash checker and a storage calculator |

## Checks
- Crawled a local production build: every sitemap URL returned 200, no duplicate titles, descriptions, or H1s, no broken internal links or heading anchors, no orphans, all JSON-LD parsed.
- Hash checker tested in a browser with a known vector and a 40 MB file. No request carried data out.
- Facts about other projects were read from their own documentation and are cited on each page.

## How we will know it worked
- Weeks: the 36 new URLs show as indexed in Search Console and Bing.
- Months: impressions and clicks grouped by the `pageType` in `intents.json`, visits referred by AI assistants, and `file_hash` and `evidence_verify` events that start on a guide.
