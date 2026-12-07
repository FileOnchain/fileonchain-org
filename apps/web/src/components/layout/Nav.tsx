"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { FiMenu, FiX } from "react-icons/fi";
import { motion, LayoutGroup } from "motion/react";
import { cn } from "@/lib/cn";
import ThemeSwitch from "@/components/ThemeSwitch";
import NavAccount from "@/components/layout/NavAccount";

interface NavLink {
  href: string;
  label: string;
}

const PRIMARY_LINKS: NavLink[] = [
  { href: "/upload-file", label: "Upload file" },
  { href: "/agent-evidence", label: "Agent Evidence" },
  { href: "/explorer", label: "Explorer" },
  { href: "/protocol", label: "Protocol" },
  { href: "/verify", label: "Verify" },
  { href: "/cloud", label: "Cloud" },
  { href: "/integrations", label: "Integrations" },
  { href: "/docs", label: "Docs" },
  { href: "/dashboard", label: "Dashboard" },
];

/**
 * Nav — sticky top navigation. Renders primary links, the identity button
 * (session + wallet), and the theme toggle. Collapses to a hamburger menu
 * below the `md` breakpoint. Uses a LayoutGroup with a shared `layoutId`
 * on the active-link pill so the highlight slides between routes instead
 * of appearing/disappearing abruptly.
 */
const Nav = () => {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  // Hash links (e.g. /#dropzone) count as active on their base route.
  const isActive = (href: string) => {
    const route = href.split("#")[0] || "/";
    return route === "/"
      ? pathname === "/"
      : pathname === route || pathname.startsWith(`${route}/`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md supports-[backdrop-filter]:bg-surface/92">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 md:gap-6 md:px-6">
        <Link href="/" className="group flex items-center gap-2 shrink-0" aria-label="FileOnChain home">
          <Image
            src="/logo/svg/fileonchain-logo-white-blue.svg"
            alt=""
            width={28}
            height={28}
            className="dark:hidden"
            priority
          />
          <Image
            src="/logo/svg/fileonchain-logo-clear-blue.svg"
            alt=""
            width={28}
            height={28}
            className="hidden dark:block"
            priority
          />
          <span className="hover-underline hidden font-semibold tracking-tight text-foreground group-hover:[background-size:100%_2px] group-focus-visible:[background-size:100%_2px] sm:inline">
            FileOnChain
          </span>
        </Link>

        <LayoutGroup id="nav-pill">
          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {PRIMARY_LINKS.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "hover-underline relative rounded-md px-3 py-1.5 text-sm font-medium",
                    active ? "text-foreground" : "text-muted hover:text-foreground",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-pill"
                      className="absolute inset-0 -z-10 rounded-md bg-surface-elevated shadow-elev-1"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>

        <div className="ml-auto flex items-center gap-2">
          <NavAccount />
          <ThemeSwitch />

          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {mobileOpen ? <FiX size={18} /> : <FiMenu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav aria-label="Primary mobile" className="md:hidden border-t border-border bg-surface">
          <ul className="mx-auto flex max-w-7xl flex-col gap-1 p-2">
            {PRIMARY_LINKS.map((link) => {
              const active = isActive(link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-surface-elevated text-foreground"
                        : "text-muted hover:text-foreground hover:bg-surface-elevated",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
};

export default Nav;
