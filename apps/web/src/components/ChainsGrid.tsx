"use client";

import * as React from "react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { FiCheck } from "react-icons/fi";
import {
  CHAIN_FAMILIES,
  CHAIN_FAMILY_LABELS,
  CHAIN_FAMILY_TAGLINES,
  type ChainConfig,
  type ChainFamily,
  ACTIVE_CHAINS,
} from "@fileonchain/sdk";
import { useChain } from "@/hooks/useChain";
import { useVisibleChains } from "@/hooks/useVisibleChains";
import { Badge } from "@/components/ui/Badge";
import { ChainStatusBadge } from "@/components/chain/ChainStatusBadge";
import ScrollReveal from "@/components/ScrollReveal";

/**
 * ChainsGrid, editorial grid of every registered network, grouped by
 * runtime (`CHAIN_FAMILIES`). Each tile shows the icon, full name,
 * rollout status, native currency, and whether it's a testnet. The
 * active chain gets a highlighted ring. Clicking a tile sets it as the
 * active chain, this keeps the explorer / wallet / upload flow in sync.
 *
 * The heading counts only networks open for anchoring (`status:
 * "active"`); roadmap adapters are listed with their badge but never
 * counted as supported, so the copy stays within each network's
 * integration status.
 */

const RUNTIMES = CHAIN_FAMILIES;
type Runtime = ChainFamily;

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface ChainTileProps {
  chain: ChainConfig;
  active: boolean;
  onSelect: () => void;
}

const ChainTile = ({ chain, active, onSelect }: ChainTileProps) => {
  const iconSrc = chain.icon;
  // Planned/deprecated chains show their status but can't become the
  // active chain, the active chain feeds the upload flow.
  const selectable = chain.status === "active";
  return (
    <motion.button
      type="button"
      onClick={selectable ? onSelect : undefined}
      whileHover={selectable ? { y: -2 } : undefined}
      whileTap={selectable ? { scale: 0.98 } : undefined}
      transition={{ duration: 0.16, ease: EASE_OUT }}
      aria-pressed={active}
      aria-disabled={!selectable || undefined}
      className={
        "group relative flex w-full items-center gap-3 overflow-hidden rounded-xl border bg-surface p-3 text-left transition-colors duration-base ease-out-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary " +
        (selectable ? "hover:border-primary/40 " : "cursor-not-allowed opacity-60 ") +
        (active ? "border-primary bg-primary/5" : "border-border")
      }
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-elevated">
        <Image
          src={iconSrc}
          alt={chain.name}
          width={24}
          height={24}
          className="h-6 w-6 object-cover"
        />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-semibold text-foreground">
            {chain.shortName}
          </span>
          <ChainStatusBadge status={chain.status} />
          {chain.testnet && (
            <Badge variant="warning" size="sm">
              Testnet
            </Badge>
          )}
          {active && <FiCheck size={14} className="shrink-0 text-success" />}
        </div>
        <span className="block truncate text-[11px] text-muted">
          {chain.name} · {chain.nativeCurrency.symbol}
        </span>
      </div>
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-0.5 origin-top scale-y-0 bg-primary transition-transform duration-base ease-out-soft group-hover:scale-y-100"
      />
    </motion.button>
  );
};

const ChainsGrid = () => {
  const { activeChain, setActiveChainId } = useChain();
  const visibleChains = useVisibleChains();
  const liveChains = visibleChains.filter((c) => c.status === "active");
  // Heading count comes from the registry, not the testnet-filtered list, so
  // it matches the hero and 404 copy.
  const liveRuntimes = new Set(ACTIVE_CHAINS.map((c) => c.family)).size;
  const roadmapCount = visibleChains.length - liveChains.length;

  return (
    <ScrollReveal as="section" stagger amount={0.15} className="w-full">
      <header className="mb-8 flex flex-col items-start gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">
            Supported chains
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {ACTIVE_CHAINS.length} live {ACTIVE_CHAINS.length === 1 ? "network" : "networks"} across{" "}
            {liveRuntimes} {liveRuntimes === 1 ? "runtime" : "runtimes"}.
            {roadmapCount > 0 && (
              <span className="block text-base font-medium text-muted md:text-lg">
                {roadmapCount} more on the{" "}
                <Link href="/integrations" className="underline underline-offset-2 hover:text-foreground">
                  roadmap
                </Link>
                .
              </span>
            )}
          </h2>
        </div>
        <p className="max-w-sm text-sm text-muted">
          Each network settles anchors its own way, and the registry itself charges
          nothing beyond that network&apos;s transaction fee. Anchoring the same file on
          several networks is optional, and each one charges its own fee, so
          redundancy has a real cost.
        </p>
      </header>

      <div className="space-y-6">
        {RUNTIMES.map((runtime: Runtime) => {
          const familyChains = visibleChains.filter((c) => c.family === runtime);
          // Roadmap adapters collapse into one muted line per runtime so
          // the live networks keep the space.
          const chains = familyChains.filter((c) => c.status !== "planned");
          const plannedCount = familyChains.length - chains.length;
          return (
            <motion.section
              key={runtime}
              variants={{
                hidden: { opacity: 0, y: 12 },
                show: {
                  opacity: 1,
                  y: 0,
                  transition: { duration: 0.5, ease: EASE_OUT },
                },
              }}
              className="rounded-2xl border border-border bg-surface-elevated/40 p-4 md:p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                  {CHAIN_FAMILY_LABELS[runtime]}
                </span>
                <span className="font-mono text-[10px] text-muted">
                  {chains.length} live
                  {plannedCount > 0 && ` · +${plannedCount} on the roadmap`}
                </span>
              </div>
              <p className="mb-3 text-[11px] text-muted/90">
                {CHAIN_FAMILY_TAGLINES[runtime]}
              </p>
              {chains.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {chains.map((chain) => (
                  <ChainTile
                    key={chain.id}
                    chain={chain}
                    active={chain.id === activeChain.id}
                    onSelect={() => setActiveChainId(chain.id)}
                  />
                ))}
              </div>
              )}
            </motion.section>
          );
        })}
      </div>
    </ScrollReveal>
  );
};

export default ChainsGrid;
