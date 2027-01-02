# Architecture: account backend

Reference material moved out of the root `CLAUDE.md`, which keeps only the
rules every session needs. Keep this current when the code changes.

Auth, DB, credits, API keys, BYOK.

The account system is **real** (NextAuth v5 + Neon Postgres + Drizzle) while
chain-side operations behind it stay mock:

- **DB** — schema in `src/lib/db/schema.ts`; client in `src/lib/db/index.ts`
  (Neon **WebSocket** driver — credit debits need interactive transactions;
  created lazily so builds pass without `DATABASE_URL`). Migrations live in
  `apps/web/drizzle/` (`db:generate` after schema edits). Money is bigint
  micro-USDC. Server-only env access goes through `src/lib/env.ts`.
- **Auth** — `src/lib/auth/` (`config.ts`, `index.ts` exporting
  `auth`/`requireUser`). JWT sessions. Google/GitHub providers register only
  when their env creds are set; the `"wallet"` Credentials provider accepts a
  nonce-bound sign-message proof verified per family in `verify-wallet.ts`
  (Tier 2 verifiers under `lib/auth/verifiers/`). `WALLET_FAMILIES` in
  `wallet-message.ts` is the auth-capable list — TON and Hedera anchor but
  can't sign in yet. Client proof collection is `hooks/useWalletProof.ts`.
  Guards: `app/dashboard/layout.tsx` server layout redirect + `requireUser()`
  in routes — **no Edge middleware** (Neon driver is Node-only).
  The `user` table carries `created_at`, `updated_at` (name, email or image
  changes) and `last_visit_at`, which the `session` callback writes through
  `lib/server/last-visit.ts` at most once an hour. API-key calls are not
  visits. Auth.js selects every `user` column, so a migration that adds one
  must run before the deploy that uses it.
- **Services** — `src/lib/server/*`: `credits.ts` (ledger, advisory-lock
  debits), `api-keys.ts` (hashed `fok_` keys), `anchor-service.ts` +
  `anchor-worker.ts` (server-side anchoring shared by `/api/uploads` and
  `/api/v1/anchor` — anchors the file CID for real through the SDK clients
  when the chain is provisioned AND its `ANCHOR_*` signer env vars are set;
  otherwise the hosted job fails with a readiness error and refunds credits;
  on a real send failure the job is marked failed and credits are refunded),
  `byok.ts` + `lib/byok/providers.ts`, `activity.ts` (`logActivity`),
  `queries.ts`, `preferences.ts` (shared vocabulary in the client-safe
  `src/lib/preferences.ts`), `organizations.ts` (throws
  `OrgError(status, message)`).
- **Mock seams to make real later**: deposit confirmation
  (`api/credits/deposit/[id]/confirm` — replace with a USDC Transfer
  watcher), `byok.ts` validation (real Auto Drive call), and the per-chain
  deployments themselves — real sends wait on deployments recorded in
  `chains.ts` (see `docs/deploy/`) plus funded `ANCHOR_*` signers. Mainnet
  memo-anchoring flags (Cosmos/TRON/Cardano/TON) flip on after testnet QA.
- Env vars are documented in `apps/web/.env.example`; all are optional for
  `pnpm build`, but runtime account features need `DATABASE_URL` +
  `AUTH_SECRET` (and `BYOK_ENCRYPTION_KEY` for BYOK).
