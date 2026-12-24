# Discoverability profile: fileonchain.org

Updated 2026-12-24.

- **Purpose:** portable evidence for files and AI agent runs. Hash a file, sign it, record the hash on public networks, and let anyone verify it locally.
- **Audience:** developers and teams shipping AI agents, release maintainers, people who need to show a file existed or has not changed, and the people who receive that evidence.
- **Production URL:** https://fileonchain.org
- **Stack:** Next.js App Router in `apps/web`, prerendered, deployed on Netlify.
- **Metadata:** `src/lib/seo.ts` (`pageMetadata`), `src/lib/structured-data.ts`, `src/lib/public-pages.ts` (sitemap and llms.txt), `src/app/{sitemap,robots}.ts`.

## Data sources

| Source | Entities | Used by |
| --- | --- | --- |
| `packages/utils/src/chains.ts` | 12 chain families, statuses, addresses | `/integrations`, `/integrations/<family>` |
| `packages/utils/src/storage.ts` | Payload and chunk limits per family | `/tools/storage-calculator`, the storage guide |
| `apps/web/content/{guides,compare,glossary,blog}` | Markdown pages | The routes of the same name |
| `docs/protocol`, `docs/profiles` | Specifications | `/protocol`, `llms-full.txt` |
| Indexed CIDs (Postgres) | One row per anchor | `/explorer/<cid>`, reached through search and not in the sitemap |

## Route map

| Pattern | Indexable | Count |
| --- | --- | --- |
| Static public pages | Yes | 21 |
| `/guides/<slug>` | Yes | 6 |
| `/compare/<slug>` | Yes | 6 |
| `/glossary/<slug>` | Yes, terms with a body | 16 |
| `/integrations/<family>` | Only with a network open for uploads | 3 of 12 |
| `/blog/<slug>` | Yes | 16 |
| `/dashboard`, `/login`, `/profile`, `/cloud/*` | No | |

## Measurement

GA4 is wired (`cta_click`, `evidence_verify`, `file_hash`, `cid_search`). No Search Console or Bing export was available, so every estimate in the roadmap is unmeasured.
