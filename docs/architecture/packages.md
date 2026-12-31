# Architecture: monorepo and packages

Reference material moved out of the root `CLAUDE.md`, which keeps only the
rules every session needs. Keep this current when the code changes.

## Repository map

The pnpm workspace monorepo:

- **`apps/web`** — Next.js webapp: agent-evidence marketing + creation
  flow, the public `/verify` page (no account, no wallet), an explorer,
  private-cache payments, donations, and a credits dashboard.
- **`packages/`** — the publishable `@fileonchain/*` packages:
  - `protocol/` — `@fileonchain/protocol`, the standalone (zero-dep)
    Evidence Protocol core: envelope types, canonical JSON, sha256,
    Merkle, artifact/envelope signing payloads (context-bound: protocol id
    + version + profile + purpose + scope), envelope digest (canonical
    envelope minus the `envelope` member), tagged adapter receipts,
    profile/adapter registries, validation, and `legacy-evidence-v1`
    migration. Conformance fixtures live in `packages/protocol/fixtures/`.
    MUST NOT import MCP/API/DB/wallet/framework code.
  - `agent-profile/` — `@fileonchain/agent-profile`, the Agent Evidence
    Profile (`org.fileonchain.agent/v1`): run/model/tool-call/approval/
    policy claims, validation (runId + agentId required), and
    `buildAgentEvidence`. Registers itself with the protocol on import.
  - `verify/` — `@fileonchain/verify`, the deterministic local verifier:
    **isomorphic** core (EIP-191 via viem, ed25519 via @noble/curves — no
    node:crypto; the webapp uses it client-side) + the `fileonchain` CLI
    (`verify` / `migrate` subcommands; `fileonchain-verify` is an alias).
    Structured results: `valid | valid-with-warnings | incomplete |
    invalid`, grouped checks, artifact vs envelope signatures reported
    separately, unknown adapters/profiles reported *unknown* never failed.
    The most important product component — treat its correctness
    accordingly.
  - `utils/` — `@fileonchain/utils`, the dependency-free chain core:
    network registry with honest `integrationStatus`, CID validation, the
    anchor payload vocabulary, storage budgets, orchestration helpers —
    plus the **legacy** `evidence.ts`/`manifest.ts` (the pre-separation
    `legacy-evidence-v1` format; kept verifiable + migratable, do not
    extend it — new work targets `packages/protocol`).
  - `sdk-<family>/` ×12 — `@fileonchain/sdk-evm` … `sdk-hedera`, one anchor
    client per chain family. `sdk-evm` also owns the generated ABIs.
  - `api/` — `@fileonchain/api`, typed client for the FileOnChain Cloud
    HTTP API (`/api/v1/*`, `fok_` key auth).
  - `sdk/` — `@fileonchain/sdk`, the **reference SDK** umbrella: root =
    utils + EVM ABIs, `./<family>` subpaths for the anchor clients,
    `./api` for the Cloud client, and the evidence surface —
    `./protocol`, `./agent-profile`, and `./evidence` (high-level
    `createEvidence` / `sealAgentRun` / `signEnvelope` /
    `settlementReceiptFromAnchor`). The webapp depends only on this.
  - `mcp/` — `@fileonchain/mcp`, stdio MCP server — a **Cloud + SDK
    integration, not part of the protocol**: local registry/verify tools
    (including `verify_evidence`, fully in-process) + Cloud-backed
    anchoring tools behind `FILEONCHAIN_API_KEY`.
- **`.github/actions/seal-release/`** — starter composite GitHub Action
  (workspace package `@fileonchain/seal-release-action`): hashes release
  artifacts into a manifest, seals it with `@fileonchain/sdk/evidence`,
  verifies, attaches to the GitHub Release, appends the badge. Dogfooded
  by `.github/workflows/seal-release.yml`. Installs the SDK from the
  monorepo at run time because the packages are not on npm yet.
- **`contracts/`** — one directory per runtime (`evm/` Foundry, `aptos/` +
  `sui/` Move, `starknet/` Cairo, `near/` Rust) — see `contracts/README.md`.
  All five are **anchor-only**: free event-carrier writes for the versioned
  payloads (chunk, file, manifest), plus a first-write CID record on EVM.
  No token, no economics, no governance.

## The SDK packages: source of truth (`packages/`)

`@fileonchain/utils` (`packages/utils`) is the shared, dependency-free core:

- `src/chains.ts` — `ChainConfig` registry. `CHAINS` is a
  `readonly ChainConfig[]`; look up with `getChain(id)` /
  `getChainsByFamily(family)`; `DEFAULT_CHAIN_ID` is
  `substrate:autonomys-mainnet` (the v1 primary permanent-storage system).
  Every entry carries a rollout `status` — `"active"` (open for uploads),
  `"planned"` (roadmap adapter; not selectable, anchoring API rejects it),
  `"deprecated"` (reads only) — gated via `isChainActive` / `ACTIVE_CHAINS`
  — **and** an honest `integrationStatus`
  (`designed → implemented → tested-locally → testnet-deployed →
  mainnet-deployed → webapp-integrated → production-ready → audited`;
  absent = `"implemented"`). **Never describe a network beyond its
  integrationStatus in product copy.** The v1 launch set: Autonomys
  mainnet + Taurus (native remarks, webapp-integrated), Solana mainnet +
  devnet (native SPL Memo, webapp-integrated), EVM Sepolia + Auto EVM
  Chronos (anchor-only FileRegistry, testnet-deployed). Contract addresses
  live **on the chain entries** (`registryContract`, `cacheContract`,
  `donationContract`, `usdcContract`, `programId`, `moduleAddress`,
  `palletContract`) — no separate address maps. Family-specific fields:
  `memoAnchoring` (Cosmos, TRON, Cardano, TON), `bech32Prefix` (Cosmos),
  `hcsTopicId` (Hedera), `embedsChunkData` (Autonomys). Explorer URLs via
  `buildTxUrl` / `buildAddressUrl`; `MAINNET_CHAINS` / `TESTNET_CHAINS` /
  `getVisibleChains(showTestnets)` split testnets; webapp pickers use
  `useVisibleChains()`. **To add or change a chain or a deployed address,
  edit `chains.ts` — never hardcode chain data in webapp components** (see
  `docs/chains/checklist.md`).
- `src/evidence.ts` + `src/manifest.ts` — **legacy-evidence-v1**, the
  pre-separation evidence format (`p: "fileonchain-evidence", v: 1`).
  Frozen: kept so old packages stay verifiable (`verifyLegacyPackage` in
  @fileonchain/verify) and migratable (`migrateLegacyEvidence` in
  @fileonchain/protocol, `fileonchain migrate` CLI). Do not extend —
  new evidence work targets `packages/protocol`.
- `src/sha256.ts` — dependency-free synchronous SHA-256 + hex helpers
  (browser/Node/edge identical; `packages/protocol` carries its own copy
  so the protocol package stays standalone).
- `src/types.ts` — `ChainFamily`, `ChainId` (template-literal
  `` `${ChainFamily}:${string}` ``), `CIDRegistryRecord`.
- `src/anchor.ts` — the chain-agnostic anchoring vocabulary: versioned JSON
  payloads (`buildFileAnchorPayload` / `buildChunkAnchorPayload` /
  `parseAnchorPayload`) written identically on every family, the
  `AnchorChunk` / `ChunkedAnchorReceipt` / `AnchorProgress` types, and the
  provisioning seam (`isChainProvisioned`, `ChainNotProvisionedError`).
  The `pid` field is pure integrator attribution — it confers no fees.
- `src/storage.ts` — per-family payload budgets
  (`FAMILY_PAYLOAD_BUDGET_BYTES`), `getChunkDataBudget` / `isStorageCapable`
  / `storageChunkCount`, and the `fileonchain://<chainId>/<cid>` storage URI
  (`buildStorageUri` / `parseStorageUri`).
- `src/helpers.ts` — orchestration shared by family clients:
  `resolveFamilyChain`, `assertPayloadFits`, `batchByBytes` /
  `batchByCount`, `buildChunkedAnchorPayloads` (chunks first, file anchor
  **last** — indexers rely on that ordering), `runSequentialChunkedAnchor`.

`@fileonchain/verify` (`packages/verify`) — the deterministic local
verifier: `verifyEvidenceJson` (format auto-detect) / `verifyEnvelope` /
`verifyLegacyPackage` return a `VerificationReport` — overall status
`valid | valid-with-warnings | incomplete | invalid`, grouped checks
(`pass`/`fail`/`warning`/`unknown`/`skipped`) covering subject integrity,
artifact signatures, claimed identities/delegations, envelope digest +
envelope signatures, receipts per kind via the adapter registry, and key
status. CLI: `fileonchain verify <file> [--artifact <bytes>] [--online]
[--json]` and `fileonchain migrate <legacy> [-o out]`
(`fileonchain-verify` is a compatible alias). Isomorphic — ed25519 via
@noble/curves, EIP-191 via viem, no node:crypto — so the webapp's /verify
page runs the same core in the browser. tsup bundles the workspace deps
(`noExternal`) so the CLI bins run standalone.

Family clients, one package each (`packages/sdk-<family>`, all twelve), all
exposing `anchorChunkedFile` with the same progress/receipt shape plus a
file-level `anchorCID` for the server worker. All anchors are **free beyond
gas** — the registry is an event carrier; the payload `op` distinguishes
chunk, file, and manifest anchors. `sdk-evm` (peer viem) owns `src/abis/*`
(generated — don't hand-edit; only `fileRegistryAbi`, `cachePaymentsAbi`,
`donationEscrowAbi` exist) on a viem-free `./abis` subpath; its file-level
`anchorCID` writes through the `anchorChunk` event entrypoint (works on
every deployed registry generation), while `getCIDRecord` / `isCIDAnchored`
read the first-write record on anchor-only deployments. `sdk-substrate`
(peer @polkadot/api) — `utility.batchAll` of `system.remarkWithEvent`,
chunk bytes riding along where `embedsChunkData` is set (Autonomys).
`sdk-solana` (peer @solana/web3.js) — SPL Memo. The other nine are
**dependency-free**: the SDK owns payload building, ordering, batching,
size validation, and progress; a minimal structural signer interface owns
transport. Sui and Starknet batch anchors into one PTB/multicall;
memo/metadata/comment families send one payload per transaction with
pre-flight size checks. Peer deps are **optional**.

`@fileonchain/api` (`packages/api`) — `FileOnChainClient` wrapping the
hosted `/api/v1/*` endpoints (anchor, job polling, credits) with `fok_` key
auth; zero runtime deps. `@fileonchain/mcp` (`packages/mcp`) — stdio MCP
server: read-only registry tools + API-backed anchoring tools (env
`FILEONCHAIN_API_KEY` / `FILEONCHAIN_API_URL`); its dist bundles the
workspace deps so `node packages/mcp/dist/index.js` runs from the repo.

`@fileonchain/sdk` (`packages/sdk`) is the reference-SDK umbrella the
webapp consumes: root entry = utils + the EVM ABIs (legacy vocabulary —
kept for compatibility), `./<family>` subpaths re-export the family
packages, `./api` the Cloud client, `./protocol` and `./agent-profile`
the evidence layers, and `./evidence` the high-level DX
(`createEvidence`, `sealAgentRun`, `signEnvelope`, `subjectFromBytes`,
`settlementReceiptFromAnchor`, `storageReceipt` — protocol/profile names
stay behind subpaths so they never collide with the root's legacy
exports). Wiring conventions
shared by all packages: tsconfig extends `packages/tsconfig.base.json`;
`exports` point at `src/*.ts` for the workspace — so **every package the
umbrella re-exports must be listed in the webapp's `transpilePackages`**
(`apps/web/next.config.ts`); `publishConfig.exports` point at `dist/`
(tsup); internal deps are `workspace:^` so publishing rewrites them to real
semver ranges. Repo-level Claude Code skills live in `.claude/skills/`
(`fileonchain-anchor`, `fileonchain-chains`, `fileonchain-packages`).
