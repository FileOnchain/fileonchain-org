"use client";

import * as React from "react";
import Link from "next/link";
import { FiLink, FiLayers, FiShield, FiSearch, FiArrowRight } from "react-icons/fi";
import ChunkFlowVisual from "@/components/ChunkFlowVisual";
import ScrollReveal from "@/components/ScrollReveal";
import { useSealStates } from "@/states/seal";

/**
 * HowItWorks, the pipeline as a pinned scroll story. The steps are normal
 * document flow; the figure beside them is sticky, and `SealCanvas` morphs
 * the same cubes through sheet, digest, signature, chain, and envelope as
 * the panels pass (chapter math in `lib/seal/timeline.ts`, which expects
 * exactly `STORY_PANELS` equal panels here).
 *
 * On phones the figure fills the screen and the steps slide over it as
 * opaque cards. With reduced motion the section collapses to a plain grid;
 * without WebGL the flat diagram takes the sticky slot.
 */

const STEPS = [
  {
    n: "01",
    Icon: FiLayers,
    title: "Hash & describe",
    body:
      "Any file (a document, a dataset, an agent output) is hashed client-side with SHA-256. Provenance claims ride alongside when you want them: run id, agent id, model metadata, approvals. Manifests batch many artifacts into one root.",
  },
  {
    n: "02",
    Icon: FiShield,
    title: "Sign it",
    body:
      "Your wallet, an agent key, or an organization key signs the canonical descriptor, including delegated signing, where an agent signs on behalf of an organization. Signatures answer who; the next step answers when.",
  },
  {
    n: "03",
    Icon: FiLink,
    title: "Anchor it",
    body:
      "The hash (or Merkle root) is settled on the public systems you choose, for each system's ordinary transaction fee. Opt into permanent on-chain storage to keep the bytes too. Hash-only stays the default; raw bytes are never required.",
  },
  {
    n: "04",
    Icon: FiSearch,
    title: "Hand over the envelope",
    body:
      "Out comes one portable evidence package: subject digests, claims, signatures, receipts. Anyone can validate it locally with the open verifier, without trusting us or opening an account.",
  },
] as const;

const PANEL =
  "flex flex-col motion-safe:min-h-[92svh] motion-safe:justify-end motion-safe:pb-[8svh] motion-safe:lg:justify-center motion-safe:lg:pb-0";
const CARD =
  "rounded-2xl border border-border bg-surface p-5 motion-reduce:h-full motion-safe:lg:border-0 motion-safe:lg:bg-transparent motion-safe:lg:p-0";

const HowItWorks = () => {
  const mode = useSealStates((state) => state.mode);
  const digest = useSealStates((state) => state.digest);
  return (
    <section aria-labelledby="pipeline-heading" className="w-full">
      <div
        data-seal="story"
        className="relative motion-safe:lg:grid motion-safe:lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] motion-safe:lg:gap-14"
      >
        <div className="absolute inset-0 lg:static lg:order-2 motion-reduce:hidden">
          <div
            data-seal="story-stage"
            className="sticky top-[8svh] flex h-[56svh] cursor-grab touch-pan-y select-none items-center active:cursor-grabbing lg:top-0 lg:h-[100svh]"
          >
            {mode === "static" && <ChunkFlowVisual />}
          </div>
        </div>

        <div className="pointer-events-none relative motion-reduce:grid motion-reduce:gap-4 motion-reduce:md:grid-cols-2">
          <header className={`${PANEL} motion-reduce:md:col-span-2`}>
            <div className={`pointer-events-auto ${CARD}`}>
              <h2
                id="pipeline-heading"
                className="text-balance text-3xl font-bold tracking-tight text-foreground md:text-5xl"
              >
                Four steps from file to evidence.
              </h2>
              <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
                The same pipeline the SDK, the hosted API, and the MCP server run
                through, whether the artifact is a single file, one agent output, or a
                whole session batched behind a signed manifest.
              </p>
            </div>
          </header>

          {STEPS.map(({ n, Icon, title, body }) => (
            <article key={n} className={PANEL}>
              <div className={`pointer-events-auto ${CARD}`}>
                <div className="flex items-center gap-2 text-muted">
                  <Icon size={16} aria-hidden />
                  <span className="font-mono text-xs">Step {Number(n)} of 4</span>
                </div>
                <h3 className="mt-3 text-2xl font-bold tracking-tight text-foreground md:text-4xl">
                  {title}
                </h3>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-muted md:text-base">
                  {body}
                </p>
                {n === "01" && (
                  <p className="mt-4 max-w-md break-all font-mono text-xs leading-relaxed text-foreground">
                    {digest}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Subtle call-out strip below the steps. */}
      <ScrollReveal
        className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border bg-surface/40 px-4 py-3 text-xs text-muted"
      >
        <div className="flex items-center gap-2">
          <FiSearch size={14} className="text-primary" />
          <span>
            Received an evidence package? You don&apos;t need an account, or us, to
            check it. Paste it into the{" "}
            <Link
              href="/verify"
              className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
            >
              verifier
            </Link>{" "}
            or run the open-source CLI locally.
          </span>
        </div>
        <Link
          href="/verify"
          className="inline-flex items-center gap-1 font-mono text-foreground hover:text-primary"
        >
          fileonchain verify
          <FiArrowRight size={12} />
        </Link>
      </ScrollReveal>
    </section>
  );
};

export default HowItWorks;
