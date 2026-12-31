# CLAUDE.md

Guidance for coding agents in this repository. The whole file is loaded in
every session, so keep it to commands, layout, and the rules an agent would
otherwise get wrong (budget: 4,000 tokens, about 16,000 characters).
Reference detail goes in the linked docs; update those when architecture
changes.

## What this is

FileOnChain is portable, independently verifiable evidence, organized as
**four named layers** (never blur them):

1. **FileOnChain Evidence Protocol**: the neutral spec
   (`docs/protocol/evidence-protocol.md`, `packages/protocol`). Assumes
   nothing about files, AI, or chains.
2. **Agent Evidence Profile**: opinionated AI-agent claims under
   `org.fileonchain.agent` (`docs/profiles/agent-evidence-v1.md`,
   `packages/agent-profile`).
3. **FileOnChain Cloud**: the hosted commercial product
   (`docs/product/fileonchain-cloud.md`). Cloud-only concerns never leak
   into the protocol.
4. **Reference implementations**: SDKs, verifier, CLI, adapters, webapp.
   They must not define undocumented protocol behavior.

**There is no FOCAT token, staking, jury, bridge, or token governance
anywhere in v1.** That experiment is preserved on the branch
`archive/focat-verification-market`; never reintroduce its concepts into
active code or copy. Hosted services charge account credits/USDC; anchoring
costs each chain's gas.

## Layout

- `apps/web`: Next.js webapp (marketing, `/verify`, explorer, dashboard, API
  routes).
- `packages/`: the publishable `@fileonchain/*` packages: `protocol`,
  `agent-profile`, `verify` (verifier + `fileonchain` CLI), `utils` (chain
  registry + anchor vocabulary), `sdk-<family>` x12, `api` (Cloud client),
  `sdk` (umbrella, the reference SDK), `mcp`.
- `contracts/`: `evm` (Foundry), `aptos` + `sui` (Move), `starknet` (Cairo),
  `near` (Rust). All are anchor-only event carriers; see
  `contracts/README.md`.
- `.github/actions/seal-release/`: composite Action that seals releases.
- `docs/`: specs, ADRs (`docs/adr/`), deploy guides, architecture.

Read the matching doc before working in an area:

| Working on | Read |
| --- | --- |
| Any package, SDK client, or the verifier | `docs/architecture/packages.md` |
| Webapp routes, components, hooks, stores, real vs mock reads | `docs/architecture/webapp.md` |
| Auth, DB, credits, API keys, BYOK, hosted anchoring | `docs/architecture/account-backend.md` |
| Metadata, sitemap, JSON-LD, analytics events, a new public page | `docs/architecture/seo-analytics.md` |
| Adding or changing a chain | `docs/chains/checklist.md`, `docs/integrations/status.md` |
| Blog posts, guides, comparisons, glossary | `apps/web/content/README.md`, `apps/web/content/blog/README.md` |

## Commands

Use pnpm (not npm/yarn/bun) at the version pinned by `packageManager`, and a
Node version that satisfies `engines`, both in the root `package.json`. Run
from the repo root:

```bash
pnpm dev            # webapp dev server on http://localhost:3000
pnpm build          # builds every package, then the webapp (the real gate)
pnpm lint           # package typechecks + webapp ESLint
pnpm test           # vitest in every package that has tests
pnpm clean          # remove build outputs
```

Scope to one package with `pnpm --filter @fileonchain/utils build` or
`pnpm --filter "@fileonchain/sdk-*" lint`.

**Verify changes with `pnpm build`**: it catches server/client boundary
errors that `tsc` alone misses. Webapp unit tests live in `apps/web/test/`
(`pnpm --filter @fileonchain/web test`).

Database (Neon Postgres via Drizzle, from `apps/web`):

```bash
pnpm --filter @fileonchain/web db:generate   # regenerate migrations after editing schema.ts
pnpm --filter @fileonchain/web db:push       # push schema to $DATABASE_URL (dev)
pnpm --filter @fileonchain/web db:migrate    # apply committed migrations
pnpm --filter @fileonchain/web db:studio     # browse data
```

The protocol layer DOES have tests (vitest) and conformance fixtures —
run them whenever touching `packages/protocol`, `packages/agent-profile`,
or `packages/verify`:

```bash
pnpm --filter @fileonchain/protocol test
pnpm --filter @fileonchain/verify test     # includes the fixture conformance run
# Regenerate fixtures ONLY on intentional protocol changes (they are
# deterministic; a diff means the protocol's bytes changed):
cd packages/verify && node scripts/generate-fixtures.mjs
```

Contracts (only when touching them; CI runs the same suites with pinned
toolchains in `.github/workflows/contracts.yml`):

```bash
cd contracts/evm && forge build && forge test        # Solidity
cd contracts/near && cargo test -p fileonchain-registry
cd contracts/starknet && scarb build
cd contracts/aptos && aptos move test
cd contracts/sui && sui move test
```

After changing an EVM contract, regenerate the SDK ABIs:
`cd contracts/evm && forge build`, then
`node ../../packages/sdk-evm/scripts/extract-abis.mjs` (run from
`contracts/evm`).

## Rules by area

**Packages**

- `packages/protocol` is standalone and zero-dependency: it MUST NOT import
  MCP/API/DB/wallet/framework code.
- `packages/verify` is the most important product component. Its core stays
  isomorphic (no `node:crypto`; the browser runs it), and unknown
  adapters/profiles are reported *unknown*, never failed.
- `packages/utils/src/{evidence,manifest}.ts` is the frozen
  `legacy-evidence-v1` format. Do not extend it; new evidence work targets
  `packages/protocol`.
- **Chain data and deployed addresses live only in
  `packages/utils/src/chains.ts`**; never hardcode them in the webapp.
- Chunked anchors send chunks first and the file anchor **last**; indexers
  rely on that order.
- `packages/sdk-evm/src/abis/*` is generated; don't hand-edit.
- Every package the `@fileonchain/sdk` umbrella re-exports must be listed in
  `transpilePackages` (`apps/web/next.config.ts`). Internal deps are
  `workspace:^`.

**Webapp**

- Anchoring is real where a chain is provisioned; `lib/mock/*` is only the
  fallback (`ChainNotProvisionedError`). Don't add mocks where a real read
  path exists.
- Uploads default to evidence-only: bytes never leave the client unless the
  user opts into storage.
- Wallet code, Zustand stores, and anything using `window` or browser crypto
  belong in Client Components (`"use client"`). Dynamic-import chain SDKs.
- Never wrap the root layout's `children` in `next/dynamic({ ssr: false })`,
  and keep wallet SDKs and their providers out of the root layout.
- three.js code (`lib/seal/scene.ts`, `lib/seal/turned.ts`) is loaded only
  through a dynamic `import()`.
- No Edge middleware: the Neon driver is Node-only. Guard with the dashboard
  layout redirect and `requireUser()` in routes.
- `/openapi.json` (`src/lib/openapi.ts`) describes `/api/v1`: change a v1
  route and update it in the same PR (`test/openapi.test.ts` compares them).
- After editing `src/lib/db/schema.ts`, run `db:generate` and commit the
  migration. Money is bigint micro-USDC. Read server env through
  `src/lib/env.ts` and document new vars in `apps/web/.env.example`.
- Build page metadata with `pageMetadata()` (`src/lib/seo.ts`), never a
  hand-written `openGraph`/`twitter` block. Add new public pages to
  `src/lib/public-pages.ts` and `.discoverability/intents.json`. CI compares
  titles, canonicals, JSON-LD, robots, and sitemap with
  `.discoverability/baseline.json`; refresh it in the same PR for an intended
  change (steps in `docs/architecture/seo-analytics.md`).
- Send analytics through `trackEvent()` and the `AnalyticsEvents` map: no
  PII, envelope contents, URLs, or file names.

## Language & claims policy

Terminology is part of the protocol's honesty. The standardized terms:

| Say | Never |
| --- | --- |
| evidence **envelope** (protocol term; "evidence package" ok user-facing) | — |
| subject / artifact | "file" as the protocol concept |
| storage **system** / settlement **system** | storage chain / anchoring chain |
| multi-system settlement receipts / multi-chain anchoring | cross-chain proof |
| locally verified evidence | verified claim |
| FileOnChain Cloud | "the FileOnChain product/v1 product" |
| reference SDK / reference implementations | "the protocol SDK" |
| Agent Evidence Profile claims | AI metadata in the generic schema |

- An envelope proves existence, integrity, signing keys, and timing —
  **never claim it proves truth, legal validity, factual accuracy, or
  legal authorship**. Signed claims are assertions by the signer.
- Artifact signatures ≠ envelope signatures: who signed the subject vs
  who assembled the complete envelope. Report and describe them
  separately; never collapse verification results into one green
  "verified".
- Generic protocol surfaces must stay AI-free: agent semantics live only
  in the Agent Evidence Profile. Cloud-only fields (DB ids, billing,
  retention, access rules) must never be inserted into portable envelopes.
- Durability claims must name their dependency: retrieval works "provided
  the underlying storage history is available"; an indexer is still
  normally required for efficient discovery.
- Never describe a chain beyond its `integrationStatus`
  (`docs/integrations/status.md`); mocked flows are never "shipped".
- Legacy market vocabulary (FOCAT, validator, jury, challenge, bond,
  slash, governor, timelock, bridge, fee split, verification market) must
  not reappear outside the archive-branch reference and ADR 0001.

## Gotchas

- **`@polkadot/*` versions are pinned together** by `overrides` in
  `pnpm-workspace.yaml` (pnpm 11+ ignores the `pnpm` field of
  `package.json`), and `apps/web` lists `@polkadot/util` and
  `@polkadot/util-crypto` as direct deps to match. Move them together and
  run `pnpm build`: a mismatched `util-crypto` has broken `next build` at
  "Collecting page data" before.
- **Do not delete `apps/web/src/utils/empty-module.ts`.** It has no TS
  importers, but `apps/web/next.config.ts` (Turbopack and webpack) uses it to
  stub the `@autonomys/auto-dag-data` encryption subpath, which would pull
  `node:crypto` into the client bundle.
- **`apps/web/src/lib/crypto/aes.ts`** is a stub kept for future wiring, even
  though nothing imports it yet.
- **Vercel** builds from Root Directory `apps/web`.

## Conventions

- TypeScript + React function components; Tailwind for styling; `cn` from
  `src/lib/cn.ts` for conditional classes.
- Naming: `use<Name>States` for stores, `use<Family>Wallet` for wallet hooks,
  `PascalCase.tsx` for components.
- Webapp imports use the `@/` alias; shared chain data comes from
  `@fileonchain/sdk`.
- Before finishing a change, run `pnpm build` and confirm it's green.

## Git workflow

Branch from `origin/main` (`git fetch` first), commit in small logical steps
explaining *why*, and open a PR against `main` (`gh pr create`). Branch
prefixes: `feat/`, `fix/`, `refactor/`, `chore/`, `docs/`.
