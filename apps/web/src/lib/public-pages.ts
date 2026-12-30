import type { MetadataRoute } from "next";

/**
 * The indexable public pages, in reading order. Single source for
 * `sitemap.ts` and `llms.txt`, so the two never drift. Per-user, signed-in,
 * and unbounded per-CID pages are intentionally absent (they are `noindex`
 * or better reached through search).
 *
 * `summary` is written for answer engines: one plain sentence saying what a
 * reader finds on the page. Keep it within what the page actually shows and
 * within each network's `integrationStatus`.
 */

export type PublicPageSection =
  | "Start here"
  | "Guides and reference"
  | "Specification and docs"
  | "Tools"
  | "Project";

export interface PublicPage {
  path: string;
  title: string;
  summary: string;
  section: PublicPageSection;
  priority: number;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
}

export const PUBLIC_PAGES: readonly PublicPage[] = [
  {
    path: "/",
    title: "Home",
    summary:
      "What FileOnChain is: seal a file, a release, or an AI-agent run into a portable evidence envelope that anyone can verify locally with the open verifier.",
    section: "Start here",
    priority: 1,
    changeFrequency: "weekly",
  },
  {
    path: "/agent-evidence",
    title: "Agent Evidence",
    summary:
      "The Agent Evidence Profile in practice: sealing AI-agent runs, tool calls, approvals, and outputs into tamper-evident evidence without publishing the prompt.",
    section: "Start here",
    priority: 0.9,
    changeFrequency: "weekly",
  },
  {
    path: "/upload-file",
    title: "Upload a file",
    summary:
      "Seal any file in the browser: hash-only evidence by default (bytes never leave your device), with optional on-chain storage or an external copy.",
    section: "Tools",
    priority: 0.9,
    changeFrequency: "weekly",
  },
  {
    path: "/verify",
    title: "Verify",
    summary:
      "Public browser verifier: paste an evidence envelope (and optionally the original bytes) and get a check-by-check report. Runs in your browser; no account, no wallet.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "monthly",
  },
  {
    path: "/explorer",
    title: "Explorer",
    summary: "Search anchored content identifiers (CIDs) and their anchor records across the live networks.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "hourly",
  },
  {
    path: "/tools",
    title: "Free tools",
    summary:
      "Every free tool on the site in one list: file hashing, evidence verification, Merkle trees, canonical JSON, CIDs, and storage sizing.",
    section: "Tools",
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/tools/file-hash",
    title: "SHA-256 file hash checker",
    summary:
      "Compute the SHA-256 hash of any file in the browser, without uploading it, and compare it with a published checksum.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "yearly",
  },
  {
    path: "/tools/storage-calculator",
    title: "Onchain storage calculator",
    summary:
      "How many chunks a file of any size needs on each of twelve blockchain families, from the SDK's own per-transaction limits.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "monthly",
  },
  {
    path: "/tools/merkle-tree",
    title: "Merkle tree calculator",
    summary:
      "Build a SHA-256 Merkle root from a list, get the inclusion proof for any item, and check a proof against a root, in the browser.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "yearly",
  },
  {
    path: "/tools/json-canonicalizer",
    title: "JSON canonicalizer and hash",
    summary:
      "Turn JSON into its canonical form with sorted keys and no spaces, find duplicate keys, and get the SHA-256 of the result, in the browser.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "yearly",
  },
  {
    path: "/tools/cid-decoder",
    title: "CID decoder",
    summary:
      "Read the version, codec, hash function, and hex digest inside an IPFS CID, convert CIDv0 to CIDv1 and back, or make a CID from a SHA-256.",
    section: "Tools",
    priority: 0.8,
    changeFrequency: "yearly",
  },
  {
    path: "/guides",
    title: "Guides",
    summary:
      "Step-by-step guides: prove a file existed on a date, store a file on a blockchain, verify evidence offline, check a backup, find out why a checksum fails, and seal a release.",
    section: "Guides and reference",
    priority: 0.8,
    changeFrequency: "weekly",
  },
  {
    path: "/compare",
    title: "Comparisons",
    summary:
      "FileOnChain next to OpenTimestamps, C2PA, Sigstore, GitHub attestations, RFC 3161 timestamping, IPFS, Arweave, and AI observability tools, with when to choose each.",
    section: "Guides and reference",
    priority: 0.8,
    changeFrequency: "monthly",
  },
  {
    path: "/glossary",
    title: "Glossary",
    summary:
      "Plain definitions of evidence envelopes, artifact and envelope signatures, settlement receipts, proof of existence, trusted timestamps, CIDs, Merkle roots, and anchoring.",
    section: "Guides and reference",
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/protocol",
    title: "Protocol",
    summary:
      "The FileOnChain Evidence Protocol explained: the envelope, artifact vs envelope signatures, receipt adapters, application profiles, and what an envelope does and does not prove.",
    section: "Specification and docs",
    priority: 0.7,
    changeFrequency: "weekly",
  },
  {
    path: "/docs",
    title: "SDK Documentation",
    summary:
      "How to anchor CIDs with the @fileonchain packages: the @fileonchain/sdk umbrella, twelve per-family anchor clients, the hosted API client, and the MCP server.",
    section: "Specification and docs",
    priority: 0.7,
    changeFrequency: "weekly",
  },
  {
    path: "/whitepaper",
    title: "Documents",
    summary:
      "Index of the protocol specification, the Agent Evidence Profile, the Cloud overview, the integration status ledger, and the architecture decision records.",
    section: "Specification and docs",
    priority: 0.7,
    changeFrequency: "monthly",
  },
  {
    path: "/integrations",
    title: "Integrations",
    summary:
      "Every supported storage and settlement system with its honest integration status, from designed to production-ready.",
    section: "Specification and docs",
    priority: 0.7,
    changeFrequency: "weekly",
  },
  {
    path: "/cloud",
    title: "FileOnChain Cloud",
    summary:
      "The hosted product built on the open protocol: anchoring, evidence ingestion, agent-run sealing, hosted verification, retention, and search, paid with account credits.",
    section: "Project",
    priority: 0.7,
    changeFrequency: "weekly",
  },
  {
    path: "/cache",
    title: "Private cache",
    summary: "Pay once for an encrypted (AES-GCM) private cache of your onchain files, with tiered pricing per chain.",
    section: "Project",
    priority: 0.7,
    changeFrequency: "weekly",
  },
  {
    path: "/leaderboard",
    title: "Leaderboard",
    summary: "Uploader identities ranked by anchors written, bytes kept onchain, and donations to the public cache.",
    section: "Project",
    priority: 0.7,
    changeFrequency: "daily",
  },
  {
    path: "/donations",
    title: "Donations",
    summary: "Support the public cache: donate to the platform, fund pinning for a specific CID, or back one chain's cache layer.",
    section: "Project",
    priority: 0.6,
    changeFrequency: "weekly",
  },
  {
    path: "/blog",
    title: "Blog",
    summary: "Short technical articles on how evidence envelopes, signatures, digests, and receipts work.",
    section: "Project",
    priority: 0.6,
    changeFrequency: "weekly",
  },
  {
    path: "/changelog",
    title: "Changelog",
    summary: "Release notes for the protocol, the Agent Evidence Profile, the reference implementations, and the webapp.",
    section: "Project",
    priority: 0.6,
    changeFrequency: "weekly",
  },
  {
    path: "/about",
    title: "About",
    summary:
      "What FileOnChain is, who builds it, how it is paid for, how the site is kept accurate, and what the project does not claim.",
    section: "Project",
    priority: 0.5,
    changeFrequency: "monthly",
  },
  {
    path: "/contact",
    title: "Contact",
    summary: "Contact form for the FileOnChain team.",
    section: "Project",
    priority: 0.4,
    changeFrequency: "yearly",
  },
];
