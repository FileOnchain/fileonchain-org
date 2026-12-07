import * as React from "react";
import { ViewTransition } from "react";
import { cn } from "@/lib/cn";
import { PageFigure, type PageFigureVariant } from "@/components/layout/PageFigure";

interface PageHeaderProps {
  /** Editorial index for the page, e.g. "02": the numbered-section motif shared by interior routes. */
  index: string;
  /** Short uppercase kicker, e.g. "Cross-chain indexer". */
  kicker: string;
  title: React.ReactNode;
  lede?: React.ReactNode;
  /** Right-aligned slot for the page's primary action(s). */
  actions?: React.ReactNode;
  /** Optional annotated FIG plate at the right on lg+, like the home hero. */
  figure?: PageFigureVariant;
  className?: string;
}

/** Staggered CSS-only entrance — server-safe, no framer-motion needed. */
const reveal = (delayMs: number): React.CSSProperties => ({
  animationDelay: `${delayMs}ms`,
  animationFillMode: "backwards",
});

/**
 * PageHeader — editorial header for interior routes (explorer, cache,
 * donations, dashboard). Keeps them in the same "ledger" design language as
 * the home hero: mono index + tracked kicker over a hairline rule, a large
 * tight sans headline, and an optional lede + action slot.
 */
export const PageHeader = ({
  index,
  kicker,
  title,
  lede,
  actions,
  figure,
  className,
}: PageHeaderProps) => (
  <header className={cn("w-full", className)}>
    {/* Ledger rule — index · kicker · hairline running to the edge. */}
    <div
      className="flex items-center gap-3 animate-fade-up motion-reduce:animate-none"
      style={reveal(0)}
    >
      <ViewTransition name="page-eyebrow" share="page-morph">
        <span className="font-mono text-[10px] font-semibold tracking-[0.22em] text-primary">
          N°{index}
        </span>
      </ViewTransition>
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted">
        {kicker}
      </p>
      <span aria-hidden className="hairline min-w-8 flex-1 opacity-60" />
    </div>

    <div className={cn("mt-5 flex flex-col gap-6 md:flex-row md:justify-between", figure ? "lg:items-center" : "md:items-end")}>
      <div className="max-w-2xl space-y-3">
        <ViewTransition name="page-title" share="page-morph">
        <h1
          className="text-balance text-4xl font-bold leading-[1.02] tracking-tight text-foreground md:text-5xl animate-fade-up motion-reduce:animate-none"
          style={reveal(60)}
        >
          {title}
        </h1>
        </ViewTransition>
        {lede && (
          <p
            className="text-pretty text-sm leading-relaxed text-muted md:text-base animate-fade-up motion-reduce:animate-none"
            style={reveal(120)}
          >
            {lede}
          </p>
        )}
      </div>
      {figure && <PageFigure variant={figure} />}
      {actions && (
        <div
          className="flex shrink-0 flex-wrap items-center gap-2 animate-fade-up motion-reduce:animate-none"
          style={reveal(160)}
        >
          {actions}
        </div>
      )}
    </div>
  </header>
);

export default PageHeader;
