# Architecture: the webapp (`apps/web`)

Reference material moved out of the root `CLAUDE.md`, which keeps only the
rules every session needs. Keep this current when the code changes.

## Layout

- **`@/*` path alias** → `apps/web/src/*`. Shared chain types/metadata import
  from `@fileonchain/sdk`; only web-specific code uses `@/...`.
- **`src/app/`** — App Router. Routes: `/` (agent-evidence homepage +
  creation flow), `/agent-evidence` (product page), `/verify` (public
  browser verifier — no account, no wallet), `/integrations` (honest
  statuses), `/protocol` (envelope + layers explainer), `/whitepaper`
  (documents index), `/explorer` (+ `/explorer/[cid]`), `/cache`,
  `/donations`, `/leaderboard` (uploaders only),
  `/profile/[address]`, `/changelog` (+ `/changelog/feed.xml` RSS; both
  generated at build time from the root `CHANGELOG.md` via
  `lib/changelog/`), `/blog` (+ `/blog/[slug]` and `/blog/feed.xml`
  RSS; all prerendered from `apps/web/content/blog/*.md` via
  `lib/blog/`, authoring rules in that folder's `README.md`; drafts
  show in dev only), `/guides`, `/compare`, and `/glossary` (+ `[slug]`;
  evergreen Markdown from `apps/web/content/{guides,compare,glossary}`
  via `lib/learn/`, one template in `components/learn/LearnArticle.tsx`,
  authoring rules in `content/README.md`; a glossary entry without a body
  is listed on the index only), `/integrations/[family]` (one page per
  chain family from the registry + `lib/networks/families.ts`; `noindex`
  and out of the sitemap until one of its chains is `active`),
  `/tools` (index, generated from the `Tools` section of
  `lib/public-pages.ts`) with `/tools/{file-hash,storage-calculator,
  merkle-tree,json-canonicalizer,cid-decoder}` (fully client-side; one
  template in `components/tools/ToolPage.tsx`, pure logic in `lib/tools/`),
  `/about`, `/<kind>/<slug>.md` (Markdown version of every guide,
  comparison, glossary, and blog page: `lib/markdown.ts`, served by
  `app/md/[kind]/[slug]` through a rewrite in `next.config.ts`),
  `/contact` (public form; `POST /api/contact`
  validates with `lib/contact.ts`, rate-limits per IP, and emails the
  team through Resend via `lib/server/resend.ts`; needs `RESEND_API_KEY`
  + `CONTACT_TO_EMAIL` + `CONTACT_FROM_EMAIL`, else 503), `/login`, and
  the auth-guarded `/dashboard`
  (+ `logs`, `credits`, `keys`, `byok`, `preferences` subroutes). API routes
  under `app/api/`: the mock trio (`cid`, `search-file`, `upload-fallback`)
  plus the account backend (`auth`, `wallets`, `credits`, `keys`, `byok`,
  `uploads`, `preferences`, `organizations`), the auth-optional
  `recommendations/upload` (Upload Advisor), the API-key-scoped `v1/`
  namespace (`v1/anchor`, `v1/credits`), and the public distribution
  pair `api/badge` (status SVG) + `api/og/verify` (social card) — both
  fetch an envelope by `?url=` through the request-forgery fence in
  `lib/server/remote-envelope.ts` and run the offline verifier; their
  wording is the verifier's status, never "verified". `/verify` is a
  server page whose `generateMetadata` points `og:image` at the card
  when `?url=` / `?envelope=` is present. A report is headed by the
  **receipt** (`components/verify/ReceiptView.tsx`, wording and line-item
  helpers in `lib/verify/receipt.ts`): a pure rendering of the
  `VerificationReport` + its `summary`, stamped with the verifier's exact
  status, artifact and envelope signatures on separate lines, unknown
  adapters/profiles as UNKNOWN, PNG download + print. The same component
  serves the hosted `/cloud/verify/[id]` page and the uploader's
  post-anchor state (`components/upload/EvidenceReceipt.tsx`, which
  builds and verifies an unsigned envelope from a real anchor). The share
  block under it is `components/verify/ShareEvidence.tsx` (link, badge,
  badge Markdown from `lib/verify/share.ts`).
- **`src/components/`** — `ui/` primitives (Button, Modal, Card, …), `layout/`
  (Nav, Footer, PageShell), and feature folders (`explorer/`, `cache/`,
  `donations/`, `chain/`, `upload/`, `onboarding/`, `registry/`). Bare files in
  `components/` are page sections (Hero, HowItWorks, …).
  `seal/` is the homepage 3D layer: `SealCanvas` (one fixed WebGL canvas,
  mounted by `HomeContent`) follows the DOM stages marked `data-seal`
  (hero figure, pinned `HowItWorks` story). Pure parts live in
  `lib/seal/{digest,layouts,timeline}.ts` (tested in `test/seal.test.ts`);
  `lib/seal/scene.ts` and `turned.ts` import three.js and must only ever be loaded with a
  dynamic `import()`. `useSealStates` holds the typed text, its digest, and
  the mode (`static` = no WebGL2, reduced motion, or data saver, which
  shows `ChunkFlowVisual`).
- **`src/hooks/`** — one wallet hook per family (`use<Family>Wallet` for all
  twelve; injected providers, SSR-safe, chain SDKs dynamic-imported) plus
  `useWallet`, `useChain`, `useFileUploader`, `useWalletProof`,
  `useCachePayment`, `useDonation`. `useHederaWallet` is an honest seam —
  HashConnect pairing is a follow-up.
- **`src/states/`** — Zustand stores, exported as `use<Name>States`
  (`useWalletStates`, `useChainsStates`, `useThemeStates`, `useCacheStates`,
  `useDonationsStates`, `usePreferencesStates` — localStorage-persisted,
  hydrated post-mount, synced from the server row by the preferences page).
- **`src/lib/`** — `anchor/` (real pay-as-you-go sends: one sender per
  family wrapping the SDK clients, dispatched by `anchorFileOnChain`; wallet
  handles come from `useWalletStates.getState()`, heavy chain deps are
  dynamic-imported), `cid/format.ts`, `crypto/` (AES-GCM stub), `mock/`
  (see below), `site.ts` / `analytics.ts` / `faq.ts` (SEO),
  `recommendations/` (Upload Advisor: `engine.ts` is a pure, isomorphic
  rule engine; `llm.ts` — server-only, OpenRouter via `OPENROUTER_API_KEY` —
  only polishes headline/rationale copy, never the suggested settings; UI is
  `components/upload/UploadAdvisor.tsx`, gated by
  `NEXT_PUBLIC_UPLOAD_ADVISOR_ENABLED` and the per-user preference).
- **`src/types/types.ts`** — web-only types (`Account`). `ChainFamily`,
  `ChainId`, `CIDRegistryRecord` come from `@fileonchain/sdk`.

## Real versus mock anchoring and reads

**Anchoring is real where a chain is provisioned; everything else is mock.**
The pay-as-you-go upload flow sends real transactions through
`apps/web/src/lib/anchor/*` (per-family `@fileonchain/sdk` clients) and falls
back to `apps/web/src/lib/mock/*` only when a chain has nothing deployed
(`ChainNotProvisionedError`). Registry reads go through the real
`FileRegistry` contract on provisioned EVM chains (`lib/registry/reads.ts`)
plus a substrate mirror where configured. Cache and donation reads go
through real RPC in `lib/server/{cache,donations}.ts`. The explorer
indexer is DB-backed (`lib/indexer/queries.ts`). The `lib/mock/`
fallback only remains for unprovisioned chains, the per-tier marketing
pricing table, and the initial Zustand seed (now gated by the
`source: "seed" | "real"` slice — see "Mock layer" below).

**Storage is opt-in, not the default.** Uploads default to evidence-only
(hash + signatures + settlement receipts; bytes never leave the client).
Users may opt into on-chain storage — chunks sized by `getChunkDataBudget`,
bytes embedded via `includeData`, Autonomys suggested — or link an external
URI. Vocabulary in `packages/utils/src/storage.ts`; `useFileUploader` +
`components/upload/StorageSelector.tsx`; design in `docs/whitepaper.md`.

## Mock layer

`apps/web/src/lib/mock/*` returns deterministic fake data and is the
fallback for the few surfaces where the contract doesn't (yet) hold the
answer. The current real read paths:

- `registry.ts` — fallback only. Provisioned EVM chains read the real
  `FileRegistry` via `@fileonchain/sdk/evm.getCIDRecord`; substrate
  chains with a `mirrorApiUrl` read through the substrate mirror. Mock
  stays so unprovisioned chains and substrate-without-mirror still
  render a deterministic record. The mock has no `TODO` marker — the
  real path is the default.
- `cache.ts` — seeds the marketing pricing table (`CACHE_PRICING`) and
  `MOCK_CACHE_ENTRIES` for the initial Zustand state. The real read
  paths live in `lib/server/cache.ts` (user entries via `CachePaid`
  event scan + `getEntry`) and `lib/server/cache-prices.ts` (live
  `priceSingle/priceFolder/pricePermanent/treasury`). Hydration
  replaces the seed (`source: "real"`).
- `donations.ts` — seeds `MOCK_DONATIONS` for the initial Zustand
  state. The real read paths live in `lib/server/donations.ts`
  (`Donated` event scan, `treasury()`, per-chain
  `chainDonationTotal`). Hydration replaces the seed (`source: "real"`).
- `cid-indexer.ts` — back-compat re-export of the DB-backed indexer at
  `lib/indexer/queries.ts` (fed by `/api/cron/indexer-scan` on Sepolia
  + Auto EVM Chronos).
- `upload.ts` — survives only as the fallback `useFileUploader` uses
  when `lib/anchor` throws `ChainNotProvisionedError`.

The contract stores everything it can for cache/donation entries
(owner, fileId, expiresAt, active, allowList, treasury, totals), but
the original `cid` / `filename` / `sizeBytes` (cache) and the
`donation_targets` preimage mapping (donations) are intentionally not
on chain — those are off-chain table follow-ups and the source for
each is documented in `lib/server/{cache,donations}.ts`.
