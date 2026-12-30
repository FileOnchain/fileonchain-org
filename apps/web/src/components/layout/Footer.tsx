import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { FaGithub, FaLinkedin, FaTwitter } from "react-icons/fa";
import { MAINNET_CHAINS, CHAIN_FAMILIES, isChainActive } from "@fileonchain/sdk";
import { familyPath } from "@/lib/networks/pages";
import { siteConfig } from "@/lib/site";
import SocialProof from "@/components/layout/SocialProof";

const GITHUB_REPO = siteConfig.repo;

/** Networks open for uploads today — planned/deprecated entries stay off the footer. */
const ACTIVE_MAINNET_CHAINS = MAINNET_CHAINS.filter(isChainActive);

const PRODUCT_LINKS = [
  { href: "/", label: "Create evidence" },
  { href: "/agent-evidence", label: "Agent Evidence" },
  { href: "/verify", label: "Verify a package" },
  { href: "/integrations", label: "Integrations" },
  { href: "/explorer", label: "Explorer" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/dashboard", label: "Dashboard" },
] as const;

const LEARN_LINKS = [
  { href: "/guides", label: "Guides" },
  { href: "/compare", label: "Comparisons" },
  { href: "/glossary", label: "Glossary" },
  { href: "/tools", label: "Free tools" },
  { href: "/tools/file-hash", label: "File hash checker" },
  { href: "/blog", label: "Blog" },
  { href: "/#faq", label: "FAQ" },
] as const;

const RESOURCE_LINKS = [
  { href: "/protocol", label: "Protocol", internal: true },
  { href: "/whitepaper", label: "Documents", internal: true },
  { href: "/docs", label: "SDK documentation", internal: true },
  {
    href: `${GITHUB_REPO}/blob/main/docs/protocol/evidence-protocol.md`,
    label: "Protocol spec",
  },
  { href: GITHUB_REPO, label: "GitHub repository" },
  { href: "/changelog", label: "Changelog", internal: true },
  { href: "/about", label: "About", internal: true },
  { href: "/contact", label: "Contact", internal: true },
] as const;

const ORG_SOCIALS = [
  { href: siteConfig.socials.github, label: "FileOnChain on GitHub", Icon: FaGithub },
  { href: siteConfig.socials.twitter, label: "FileOnChain on X", Icon: FaTwitter },
] as const;

const AUTHOR_LINKS = [
  { href: siteConfig.author.github, label: "Marc-Aurèle on GitHub", Icon: FaGithub },
  {
    href: siteConfig.author.linkedin,
    label: "Marc-Aurèle on LinkedIn",
    Icon: FaLinkedin,
  },
  { href: siteConfig.author.twitter, label: "Marc-Aurèle on X", Icon: FaTwitter },
] as const;

const columnHeading =
  "text-[10px] font-semibold uppercase tracking-[0.22em] text-muted";
const footerLink =
  "inline-block py-0.5 text-sm text-muted transition-colors duration-base hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:rounded-sm";
const iconLink =
  "inline-flex h-6 w-6 items-center justify-center text-muted transition-colors duration-base hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:rounded";

/**
 * Footer — bottom of the layout chrome. Lives in `layout.tsx` (not page) so
 * it persists across routes. Reserves flow space (no `fixed bottom-0`) so it
 * never overlaps content.
 *
 * Server component on purpose: pure navigation + brand chrome, no motion, so
 * it ships zero client JS and is always present in static HTML. The one
 * client island is `SocialProof` (GitHub stars, npm downloads once the
 * packages are published), which hydrates its counts from
 * `/api/social-proof` so the footer's data fetch never makes the static
 * pages dynamic.
 */
const Footer = () => (
  <footer className="mt-16 border-t border-border bg-surface/40">
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-6">
      <div className="grid gap-10 md:grid-cols-12">
        {/* Brand column ------------------------------------------------ */}
        <div className="flex flex-col items-start gap-4 md:col-span-4">
          <Link
            href="/"
            className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:rounded-md"
            aria-label="FileOnChain home"
          >
            <Image
              src="/logo/svg/fileonchain-logo-white-blue.svg"
              alt=""
              width={28}
              height={28}
              className="dark:hidden"
            />
            <Image
              src="/logo/svg/fileonchain-logo-clear-blue.svg"
              alt=""
              width={28}
              height={28}
              className="hidden dark:block"
            />
            <span className="font-semibold tracking-tight text-foreground">
              {siteConfig.name}
            </span>
          </Link>
          <p className="max-w-xs text-sm leading-relaxed text-muted">
            One developer interface for portable, independently verifiable
            evidence packages, live on Autonomys and Solana today, with{" "}
            {CHAIN_FAMILIES.length} chain-family adapters in the SDK. Open
            protocol · local verifier · no account needed to verify.
          </p>
          <div className="flex items-center gap-3">
            {ORG_SOCIALS.map(({ href, label, Icon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                data-cta={`social_${label.split(" ").pop()?.toLowerCase()}`}
                data-cta-location="footer"
                aria-label={label}
                className={iconLink}
              >
                <Icon size={18} />
              </a>
            ))}
          </div>
          <SocialProof />
        </div>

        {/* Link columns ------------------------------------------------ */}
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 md:col-span-8">
          <nav aria-label="Product" className="flex flex-col gap-3">
            <p className={columnHeading}>Product</p>
            <ul className="flex flex-col gap-2">
              {PRODUCT_LINKS.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={footerLink}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Learn" className="flex flex-col gap-3">
            <p className={columnHeading}>Learn</p>
            <ul className="flex flex-col gap-2">
              {LEARN_LINKS.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={footerLink}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Resources" className="flex flex-col gap-3">
            <p className={columnHeading}>Resources</p>
            <ul className="flex flex-col gap-2">
              {RESOURCE_LINKS.map(({ href, label, ...rest }) => (
                <li key={href}>
                  {"internal" in rest ? (
                    <Link href={href} className={footerLink}>
                      {label}
                    </Link>
                  ) : (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={footerLink}
                    >
                      {label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Networks" className="flex flex-col gap-3">
            <p className={columnHeading}>Networks</p>
            <ul className="flex flex-col gap-2">
              {ACTIVE_MAINNET_CHAINS.map((chain) => (
                <li key={chain.id}>
                  <Link href={familyPath(chain.family)} className={footerLink}>
                    {chain.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      {/* Legal / meta bar --------------------------------------------- */}
      <div className="hairline mt-10 opacity-60" />
      <div className="mt-6 flex flex-col items-center justify-between gap-3 text-xs text-muted sm:flex-row">
        <p>
          © {new Date().getFullYear()} {siteConfig.name} ·{" "}
          <a
            href={`${GITHUB_REPO}/blob/main/LICENSE`}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors duration-base hover:text-foreground"
          >
            MIT License
          </a>
        </p>
        <p className="font-mono text-[11px]">
          evidence envelopes · independently verifiable
        </p>
        <div className="flex items-center gap-3">
          <span>Built by {siteConfig.author.name}</span>
          {AUTHOR_LINKS.map(({ href, label, Icon }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className={iconLink}
            >
              <Icon size={14} />
            </a>
          ))}
        </div>
      </div>
    </div>
  </footer>
);

export default Footer;
