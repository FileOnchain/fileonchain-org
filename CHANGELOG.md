# Changelog

What changed in the FileOnChain Evidence Protocol, the Agent Evidence
Profile, the reference implementations, and the webapp. Newest first.
The `/changelog` page on the website and its RSS feed
(`/changelog/feed.xml`) are generated from this file, so keep the
format regular:

- `## <version or date>` opens a release. A dated heading is
  `## 0.2.0 - 2026-10-01`; a release with no tag yet is just the date,
  `## 2026-09-09`. `## Unreleased` collects what is on `main` and not
  yet deployed.
- `### <area>` groups entries: Protocol, Profile, Verifier, SDK, Cloud,
  Webapp, Contracts, Action.
- One `- ` bullet per change. Reference pull requests as `(#123)`.
  Protocol entries that change canonical bytes must say so and name the
  regenerated fixtures.

## Unreleased

### Protocol

- Canonical JSON writes whole-number keys in string order, as the
  specification always required: `"10"` comes before `"9"`. The encoder
  used to write them in numeric order. This changes canonical bytes for
  envelopes that hold such keys, for example in free-form claims. If the
  two orders differ, a digest or signature made by the old encoder no
  longer verifies and the envelope has to be sealed again. All other
  envelopes keep their bytes. New fixture: `whole-number-keys.json`; no
  existing fixture changed
- The specification states the key order of `legacy-evidence-v1` signing
  payloads, which stay as they were so old packages keep verifying

### SDK

- All 19 `@fileonchain/*` packages are on npm, first version `0.1.0`
- The MCP server runs from a built clone again: its bundle was missing
  `@fileonchain/verify`, so `node packages/mcp/dist/index.js` stopped with
  a module error at startup

### Cloud

- The `/api/v1` endpoints are described in OpenAPI 3.1 at `/openapi.json`,
  linked from `/docs` and `llms.txt`. A test compares the description with
  the route files on pull requests
- A `/api/v1` request over a rate limit answers 429 with `code:
  rate_limited` on every endpoint. Most of them answered 500 with no body
- `PATCH /api/v1/sla` checks the role of the person behind an API key:
  only organization owners and admins can change the tier and limits, and
  project-scoped keys are refused. A key from any member was accepted
  before. Signed-in owners and admins can use it too: their changes were
  silently dropped
- `PATCH /api/v1/retention` and creating, editing, disabling, or rotating
  the secret of a webhook under `/api/v1/webhooks` have the same check:
  the API key must belong to an organization owner or admin, and
  project-scoped keys are refused. Any member's key was accepted before.
  Reading them and redelivering a webhook still work with any
  organization key
- Webhooks are delivered to public `https://` addresses only. The host is
  checked when the URL is saved, at every delivery, and on every redirect,
  so a webhook can no longer reach internal addresses. Editing a webhook
  now has the same URL rule as creating one; it used to accept any
  `http://` URL. Deliveries to an `http://` URL saved that way fail until
  it is changed. `307` and `308` redirects are followed, others count as a
  failed attempt
- The `/cloud/webhooks` page can create and disable webhooks and rotate
  their secrets. Every one of these actions was refused before, because the
  page called routes that accept API keys only. Organization owners and
  admins get the controls; other members see the list
- "Recent deliveries" on `/cloud/webhooks` lists the deliveries of all the
  organization's webhooks and names the webhook on each line. It showed the
  newest webhook's only
- Removing someone from an organization, or leaving it, revokes the
  organization and project API keys they made there. Those keys kept
  working before. Keys of people who were removed earlier are refused too
- Removing someone from an organization, or leaving it, also ends their
  project roles. A removed project lead could still change quotas and
  members, rotate the project signer, and delete the project. A project
  left without a lead goes to the organization's owner. A database
  migration applies both rules to people who were removed earlier
- Removing someone from a project revokes the API keys they made for it,
  which kept sealing into the project before. A project API key can no
  longer be created under an organization the project is not part of
- A finished bulk export can be downloaded. `GET /api/v1/exports/{id}`
  returns the `downloadToken` the download call needs, which nothing
  returned before, and the archive now has valid TAR header checksums. A
  project key starts, reads, lists, deletes, and downloads exports of its
  own project only, and its agent run index lists that project's runs
- Bulk exports no longer depend on the server's temp directory. The
  archive is built from the database while it is downloaded, so
  `POST /api/v1/exports` answers `ready` instead of `pending`, and
  `byteSize` is `null` until a first complete download. The `signerIds`
  filter is applied (it was accepted and ignored), and an invalid filter
  answers 400
- The `/cloud/exports` page can download and delete exports. Download only
  showed API instructions, and delete was always refused. Organization
  owners and admins get the controls; other members see the list
- Deleting an export removes the job, also through
  `DELETE /api/v1/exports/{id}`. The job used to stay listed as ready with
  nothing left to download
- A bulk export with no project covers the whole organization, envelopes
  of its projects included. It used to leave those out
- A project API key reads, searches, and verifies by id its own project's
  envelopes only, and `GET /api/v1/agent-runs/{runId}` lists only those. It
  could reach every envelope of the organization before. To read across
  projects, use an organization key
- `GET /api/v1/compliance-reports[/{id}]`, `GET /api/v1/webhooks[/{id}]`,
  `GET /api/v1/webhooks/{id}/deliveries`, and webhook redelivery answer 403
  to a project API key. They returned data of the whole organization. Use
  an organization key

### Webapp

- The status badge (`/api/badge`) and share card (`/api/og/verify`) connect
  only to the addresses they checked. The host was resolved a second time
  for the connection, so a DNS answer that changed in between could point
  them at an internal address
- Install snippets for the SDK, the verifier CLI, and the MCP server use
  the packages on npm
- The homepage hero is now a live 3D digest: type any text and the 256
  sapphire blades of a turned seal redraw its real SHA-256, hashed in the
  browser. The seal assembles as the page opens and comes apart in layers
  as you scroll. Further down, the same pieces stream through a twisted
  cable into the sheet, digest, signature, chain, and envelope of a pinned
  pipeline story. Reduced motion, data saver, and browsers without WebGL2
  keep the flat diagram, and three.js loads only after the page is idle
- Section entrances on the homepage play again as you scroll to them
- Three more free tools at `/tools`: a Merkle tree calculator with proof
  checking, a JSON canonicalizer with SHA-256, and a CID decoder. All run
  in the browser and send nothing out
- Three new guides (why a checksum does not match, checking a backup, and
  hash vs signature vs timestamp), two comparisons (Arweave and GitHub
  artifact attestations), seven glossary terms, and an `/about` page
- Every guide, comparison, glossary, and blog page is also available as
  plain Markdown: add `.md` to its address
- Blog posts link to related guides and posts, and `/upload-file` explains
  what happens to a file before you sign
- New `/guides`: six step-by-step guides on proving a file existed on a
  date, storing a file on a blockchain, checking evidence offline, reading
  a report, sealing a GitHub release, and timestamping many files at once
- New `/compare`: FileOnChain next to OpenTimestamps, C2PA, Sigstore,
  RFC 3161 timestamping, IPFS, and AI observability tools, with when to
  choose each
- New `/glossary`: 26 terms, 16 with their own page, linked from guides,
  comparisons, and blog posts
- New `/integrations/<family>` pages for all twelve chain families, built
  from the chain registry. Only families open for uploads are indexed
- New tools: a SHA-256 file hash checker at `/tools/file-hash` that never
  uploads the file, and a chunk calculator at `/tools/storage-calculator`
- Page titles now say what each page does, and `sitemap.xml`, `llms.txt`,
  and `llms-full.txt` include the new pages
- Markdown content supports tables
- New `/blog`, with an RSS feed at `/blog/feed.xml`. Posts are Markdown
  files in `apps/web/content/blog/`, prerendered at build time with
  article metadata and sitemap entries
- First post, "What an evidence envelope proves", at
  `/blog/what-an-evidence-envelope-proves`
- New post, "The bytes can stay where they are", at
  `/blog/the-bytes-can-stay-where-they-are`
- New post, "A settlement receipt names a transaction", at
  `/blog/a-settlement-receipt-names-a-transaction`
- Every page is server-rendered again: the wallet-pairing providers were
  loaded with `ssr: false` around the whole app, so crawlers and link
  unfurlers received an empty shell with no headings or copy (#251)
- Link previews carry a page-specific share card, the site name, and the
  Twitter handle on every route (pages that set their own Open Graph
  copy had lost the image), 404 and signed-in Cloud workspace pages no
  longer declare another URL as canonical, meta descriptions fit the
  search-snippet length, and robots.txt lets unfurlers fetch the verify
  card and the status badge (#251)
- Analytics events now cover the verify flow (runs, receipt exports,
  share controls), marketing calls to action, explorer CID search,
  BYOK keys, the add-credits funnel, onboarding, and Cloud management
  actions. Still gated by the GA id and the analytics-cookies
  preference; no envelope contents, URLs, or file names are sent (#250)
- Homepage gains a trust strip under the hero, a "who is this for"
  block with one scenario each for agent builders, release engineers,
  and archivists, and GitHub social proof in the footer (#245)
- New `/changelog` page fed by this file, with an RSS feed at
  `/changelog/feed.xml` (#245)

## 2026-09-09

### Verifier

- Verification reports carry an evidence summary: subject, signer
  counts (artifact and envelope separately), receipts per system, and
  key status, for the receipt view and the badge (#233)

### Webapp

- `/verify` renders the report as a printable receipt headed by the
  verifier's exact status; the uploader shows the same receipt after a
  real anchor lands (#233)
- Share block under every report: link, status badge SVG at
  `/api/badge`, badge Markdown, and a social card at `/api/og/verify`
  (#229)
- `/verify` loads an envelope from `?url=` or `?envelope=` and ships
  sample envelopes drawn from the conformance fixtures (#228)
- Hero: one slogan for files and agent runs, and a developer quickstart
  with SDK, CLI, and MCP tabs highlighted on the server (#230, #231)
- Stale chain copy removed; every network is described no further than
  its `integrationStatus` (#232)

### Action

- `seal-release` starter GitHub Action: hashes release artifacts into a
  manifest, seals it with `@fileonchain/sdk/evidence`, verifies, attaches
  the envelope to the GitHub Release, and appends the badge. Dogfooded on
  this repository's own releases (#229)

## 2026-09-05

### Webapp

- Anchor cost quotes come from live gas and price reads instead of the
  static table (#199)

## 2026-09-03

### Webapp

- Explorer reads the DB-backed indexer for real: recent anchors, per-CID
  pages, chunk content, and transaction lookups on Sepolia and Auto EVM
  Chronos (#187, #179)
- Hero ticker and stat tiles show indexed anchors only; nothing is
  padded with filler when the indexer is empty (#197, #198)
- Integrations page lists a network as active only when its contract is
  deployed (#190)
- Code samples are syntax-highlighted with Shiki on the server (#189)

## 2026-08-26

### Protocol

- Receipts are bound to the evidence they settle: offline settlement
  checks report `unknown` (structure only), and the online EVM check
  decodes the anchor payload from calldata and requires it to reference
  the envelope's subject or inclusion root
- Canonical JSON rejects `__proto__` keys, `-0`, and unsafe-range
  integers; a wire scanner rejects duplicate JSON keys before parsing
- Merkle trees move to RFC 6962 style leaf and internal-node domain
  separation with lone-node promotion. This changes canonical bytes:
  every conformance fixture in `packages/protocol/fixtures/` was
  regenerated, the spec was updated, and migrated legacy proofs get
  their own `fileonchain-merkle-legacy/v1` adapter

### Verifier

- The envelope digest only reports a strong pass when a valid envelope
  signature covers it; unsigned digests warn about exactly what they do
  not protect against, and reports carry an explicit `attested` flag
- ed25519 verification pinned to strict RFC 8032; key and signature hex
  must be lowercase as documented
- `fileonchain migrate` validates the legacy package before converting

### Webapp

- Uploads resume after a partial anchor instead of starting over (#160)
- One wallet-connect flow across all twelve chain families (#157)
- Security hardening pass over the account backend and API routes (#153)
- Sepolia `FileRegistry` redeployed and recorded in the chain registry
  (#155)
- Single-chunk uploads no longer break on the IPLD blockstore (#162)

## 2026-07-28

### Cloud

- Hosted anchoring fails closed: a job on a chain without a funded
  signer fails with a readiness error and refunds credits (#57)
- Cache and donation reads go through real RPC; the mock layer remains
  only for unprovisioned chains (#59)
- Memo-anchoring mainnet flags for Cosmos, TRON, Cardano, and TON stay
  off until testnet QA (#58)

## 2026-07-24

### Cloud

- FileOnChain Cloud opens to real users: hosted evidence, agent runs,
  hosted verifier page, retention, search, webhooks, and exports behind
  `fok_` API keys (#55, #37, #35)
- Wallet sign-in extended to TON and Hedera verifiers (#48, #50)

### Webapp

- Vitest brought up for the webapp's pure helpers (#42, #43, #51 to #54)

## 2026-07-11

### Protocol

- First release of the FileOnChain Evidence Protocol as a standalone,
  zero-dependency package: envelope types, canonical JSON, SHA-256,
  Merkle inclusion, context-bound artifact and envelope signing
  payloads, envelope digest, tagged adapter receipts, profile and
  adapter registries, validation, and `legacy-evidence-v1` migration.
  Protocol version 1. Conformance fixtures introduced in
  `packages/protocol/fixtures/`

### Profile

- Agent Evidence Profile v1 (`org.fileonchain.agent/v1`): run, model,
  tool-call, approval, and policy claims with `runId` and `agentId`
  required

### Verifier

- Isomorphic deterministic verifier with structured results
  (`valid`, `valid-with-warnings`, `incomplete`, `invalid`), grouped
  checks, artifact and envelope signatures reported separately, and
  unknown adapters or profiles reported as unknown, never failed
- `fileonchain` CLI with `verify` and `migrate` subcommands
  (`fileonchain-verify` stays as an alias)

### SDK

- Anchor-only family clients: no propose step, no token, free beyond gas
- High-level evidence API on `@fileonchain/sdk/evidence`; the MCP server
  gains a fully local `verify_evidence` tool

### Webapp

- Public browser verifier at `/verify`: no account, no wallet
- The whitepaper splits into the protocol spec, the profile, the product
  overview, the integration status ledger, and the ADRs

## 2026-07-10

### Contracts

- Anchor-only `FileRegistry` deployed on Ethereum Sepolia and Auto EVM
  Chronos; registry reads go through the real contract on provisioned
  chains (#31, #32, #33)

## 2026-07-04

### SDK

- The SDK splits into one package per chain family under
  `@fileonchain/sdk-<family>`, re-exported by the `@fileonchain/sdk`
  umbrella (#16)
- Chunked anchor clients with the same progress and receipt shape on
  every family (#11)

### Webapp

- Account system: sign-in, wallets, credits, API keys, BYOK, and
  preferences (#10, #12)
