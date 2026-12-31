# Architecture: SEO and analytics

Reference material moved out of the root `CLAUDE.md`, which keeps only the
rules every session needs. Keep this current when the code changes.

`src/lib/site.ts` holds `siteConfig` (name, canonical `url`, shared
descriptions) and `gaId`, both env-driven (`NEXT_PUBLIC_SITE_URL`,
`NEXT_PUBLIC_GA_ID`). The root `layout.tsx` sets `metadataBase`, a title
`template`, default OG/Twitter tags, `robots`, Organization + WebSite
JSON-LD, and mounts GA4 via `components/AnalyticsGate.tsx` **only when
`gaId` is set AND the user's analytics-cookies preference allows it**.
Custom events fire through `trackEvent(name, params)` in
`src/lib/analytics.ts` — add new events to the `AnalyticsEvents` map (GA4
snake_case names, flat scalar params, no PII) rather than calling
`sendGAEvent` directly. Marketing CTAs are tracked by delegation: add
`data-cta="<name>"` + `data-cta-location="<placement>"` to the link or
button and `components/CtaTracker.tsx` (mounted in the root layout) fires
`cta_click`, so server components stay server-only; the same tracker
fires `cid_search` for a form carrying `data-cid-search`. Verification
events carry the verifier's exact status string, never envelope contents,
URLs, or file names. The home FAQ emits `FAQPage` JSON-LD from
`src/lib/faq.ts` (single source shared with `FaqAccordion`). Social image:
`src/app/opengraph-image.tsx` via `next/og` for the homepage; every other
page gets a card painted from its own title by `api/og/page`. Per-page
metadata: server pages export `metadata`/`generateMetadata`; client pages
carry a sibling `layout.tsx`. **Always build it with `pageMetadata()` from
`src/lib/seo.ts`** (title, description, `path`, optional
`socialDescription` / `ogType` / `index: false`): Next merges metadata
shallowly per top-level key, so a hand-written `openGraph` or `twitter`
block silently drops the share image, `og:site_name`, and `twitter:site`.
Indexable public pages are listed once in `src/lib/public-pages.ts`
(path, title, one-sentence `summary`, sitemap priority); `sitemap.ts`
and the prerendered `/llms.txt` + `/llms-full.txt` (built by
`src/lib/llms.ts` from that list, the FAQ, blog Markdown, and the specs
under `docs/`) both read it, so **add a new public page there**.
Guides, comparisons, glossary pages, and open network families are added
to both automatically. `.discoverability/intents.json` records which page
owns which search question: check it before adding a page, and add the new
one. Sitemap
`lastmod` is emitted only where a real date exists (posts, newest post,
newest changelog release), never the build time. Page-level JSON-LD goes
through `components/JsonLd.tsx` + `src/lib/structured-data.ts` (links to
the root Organization/WebSite by `@id`, escapes `<`); only mark up what
the page visibly shows.
Top-level pages without a richer type of their own use
`components/PageJsonLd.tsx`, which reads `lib/public-pages.ts`.
`.github/workflows/discoverability.yml` builds the webapp on pull requests
and compares what a crawler sees with `.discoverability/baseline.json`
(titles, canonicals, `noindex`, JSON-LD, robots, sitemap, feeds). New pages
never fail it. For an intended change or a batch of new pages, build and
start the webapp with `NEXT_PUBLIC_SITE_URL=https://fileonchain.org` and no
database, then refresh the baseline in the same PR:
`python3 -I scripts/check_discoverability.py snapshot --server
http://localhost:3000 --base-url https://fileonchain.org --out
.discoverability/baseline.json`.
The root layout deliberately sets no `alternates.canonical` (it would be
inherited by 404s and nested workspace pages); the homepage sets its own
in `app/page.tsx`. `/dashboard`, `/login`, `/profile`, and the signed-in
`/cloud/*` workspace routes are `noindex`. Prefer editing `siteConfig`
over hardcoding URLs or titles. The whole tree is server-rendered: never
wrap `children` of the root layout in a `next/dynamic({ ssr: false })`
component, or every page prerenders as an empty client-side-rendering
bailout shell (see `components/providers/WalletPairingProviders.tsx`).
Keep wallet SDKs and their providers out of the root layout: the TON +
Hedera pairing providers wrap only `WalletConnectPanel` and the profile
page, because at the root they shipped ~200 KB gzipped to every page.
