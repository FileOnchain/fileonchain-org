/**
 * Single source of truth for site-wide SEO / metadata constants.
 *
 * `NEXT_PUBLIC_SITE_URL` lets deploy previews and staging override the
 * canonical origin; production falls back to the primary domain. Keep the
 * value origin-only (no trailing slash) — `metadataBase` and `sitemap.ts`
 * both resolve relative paths against it.
 */
export const siteConfig = {
  name: "FileOnChain",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://fileonchain.org").replace(
    /\/$/,
    ""
  ),
  title: "FileOnChain · Seal Any File or Agent Run. Anyone Can Verify It.",
  /** Search-snippet length (about 160 characters); the long form lives on the page. */
  description:
    "Seal a document, a dataset, a release, or an AI-agent run into portable evidence anyone can check with the open verifier. Hash-only by default.",
  ogDescription:
    "Files, releases, agent runs: sealed into portable evidence anyone can verify. Open protocol, local verifier, hash-only by default.",
  twitter: "@fileonchain",
  /** The monorepo: source, spec, fixtures, changelog, releases. */
  repo: "https://github.com/FileOnchain/fileonchain-org",
  /** Public profiles — Organization JSON-LD `sameAs` and footer links. */
  socials: {
    twitter: "https://x.com/fileonchain",
    github: "https://github.com/FileOnchain",
  },
  /** Maintainer and blog author, as already credited in the footer. */
  author: {
    name: "Marc-Aurèle Besner",
    github: "https://github.com/marc-aurele-besner",
    linkedin: "https://www.linkedin.com/in/marc-aurele-besner/",
    twitter: "https://x.com/marcaureleb",
  },
} as const;

/** Google Analytics 4 measurement id (e.g. `G-XXXXXXXXXX`), empty when unset. */
export const gaId = process.env.NEXT_PUBLIC_GA_ID ?? "";

/**
 * Google Search Console verification token (the `content` value of the
 * `google-site-verification` meta tag). Read on the server at render time, so
 * it doesn't need the `NEXT_PUBLIC_` prefix. Empty → no tag emitted.
 */
export const googleSiteVerification = process.env.GOOGLE_SITE_VERIFICATION ?? "";
