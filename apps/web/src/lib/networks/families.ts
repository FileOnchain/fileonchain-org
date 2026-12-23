import type { ChainFamily } from "@fileonchain/sdk";

/**
 * How each chain family carries an anchor. Shared by the SDK table on
 * `/docs` and the `/integrations/<family>` pages. Everything that can be
 * derived (networks, statuses, budgets, chunk counts) comes from the chain
 * registry instead; only transport facts live here.
 */
export interface FamilyTransport {
  /** Name used in headings and titles. */
  name: string;
  /** Workspace package, without the `@fileonchain/` scope. */
  pkg: string;
  /** `@fileonchain/sdk/<subpath>`. */
  subpath: string;
  /** One-line description of the call that writes an anchor. */
  method: string;
  /** Optional peer dependency of the client. */
  peer: string | null;
  signer: string;
  /** Two or three plain sentences for the family page. */
  how: string;
}

export const FAMILY_TRANSPORTS: Record<ChainFamily, FamilyTransport> = {
  evm: {
    name: "EVM chains",
    pkg: "sdk-evm",
    subpath: "evm",
    method: "FileRegistry.anchorCID contract call per chunk + file",
    peer: "viem",
    signer: "viem WalletClient",
    how: "A small FileRegistry contract receives the message and emits it as an event. It charges no fee of its own and has no token. EVM is also the one family whose anchors the reference verifier can decode online, so a settlement check here can pass without opening an explorer.",
  },
  substrate: {
    name: "Autonomys and Substrate",
    pkg: "sdk-substrate",
    subpath: "substrate",
    method: "system.remarkWithEvent batched via utility.batchAll",
    peer: "@polkadot/api",
    signer: "polkadot.js signer",
    how: "Anchors are system remarks, a call every Substrate chain already has, so there is no contract to deploy. Several remarks travel in one batch of up to 1 MiB. On Autonomys, a chunk can carry up to 64 KiB of the file itself, which makes it the suggested network for storing files as well as anchoring them.",
  },
  solana: {
    name: "Solana",
    pkg: "sdk-solana",
    subpath: "solana",
    method: "SPL Memo program (native, always provisioned)",
    peer: "@solana/web3.js",
    signer: "SolanaAnchorSigner",
    how: "Anchors are messages to the SPL Memo program, which Solana already runs, so there is no program of ours to trust. A Solana transaction fits in 1,232 bytes, which leaves room for a hash and a CID but very little for file contents. Use it to anchor, and keep the bytes somewhere else.",
  },
  aptos: {
    name: "Aptos",
    pkg: "sdk-aptos",
    subpath: "aptos",
    method: "Move module file_registry::anchor_cid",
    peer: null,
    signer: "AptosAnchorSigner",
    how: "Anchors call a Move module that emits the message as an event. The module has to be published on a network before anchoring can open there.",
  },
  cosmos: {
    name: "Cosmos Hub",
    pkg: "sdk-cosmos",
    subpath: "cosmos",
    method: "Transaction memo, one payload per tx",
    peer: null,
    signer: "CosmosAnchorSigner",
    how: "Anchors ride in the transaction memo, so no contract is needed. Cosmos Hub limits a memo to 256 characters, which fits a file-level anchor and leaves no room for file bytes.",
  },
  sui: {
    name: "Sui",
    pkg: "sdk-sui",
    subpath: "sui",
    method: "Move calls batched into programmable transaction blocks",
    peer: null,
    signer: "SuiAnchorSigner",
    how: "Anchors are Move calls grouped into programmable transaction blocks, so several chunks share one signature. The Move package has to be published on a network before anchoring can open there.",
  },
  starknet: {
    name: "Starknet",
    pkg: "sdk-starknet",
    subpath: "starknet",
    method: "anchor_cid multicalls on the Cairo FileRegistry",
    peer: null,
    signer: "StarknetAnchorSigner",
    how: "Anchors call a Cairo contract, grouped into multicalls. The size limit comes from how much data one Starknet event can hold.",
  },
  near: {
    name: "NEAR",
    pkg: "sdk-near",
    subpath: "near",
    method: "anchor_cid on the WASM registry contract",
    peer: null,
    signer: "NearAnchorSigner",
    how: "Anchors call a small contract that writes the message to the transaction log in the standard NEAR event format. The contract has to be deployed to an account before anchoring can open there.",
  },
  tron: {
    name: "TRON",
    pkg: "sdk-tron",
    subpath: "tron",
    method: "Transaction data/memo field, one payload per tx",
    peer: null,
    signer: "TronAnchorSigner",
    how: "Anchors use the memo field of an ordinary transaction, so no contract is needed. Each message takes its own transaction.",
  },
  cardano: {
    name: "Cardano",
    pkg: "sdk-cardano",
    subpath: "cardano",
    method: "CIP-20 transaction metadata (label 674)",
    peer: null,
    signer: "CardanoAnchorSigner",
    how: "Anchors are transaction metadata in the CIP-20 message format, which Cardano explorers already display. Metadata text is limited to 64 bytes per piece, so the client splits the message and joins it again on reading.",
  },
  ton: {
    name: "TON",
    pkg: "sdk-ton",
    subpath: "ton",
    method: "Text comment on a minimal self-transfer",
    peer: null,
    signer: "TonAnchorSigner",
    how: "Anchors are the text comment on a very small transfer you send to yourself. No contract is needed, and each message takes its own transfer.",
  },
  hedera: {
    name: "Hedera",
    pkg: "sdk-hedera",
    subpath: "hedera",
    method: "Consensus Service message on the registry topic",
    peer: null,
    signer: "HederaAnchorSigner",
    how: "Anchors are messages on a Hedera Consensus Service topic, which gives each one a consensus timestamp. A topic has to be created before anchoring can open on a network.",
  },
};
