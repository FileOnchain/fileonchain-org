import * as React from "react";

export type PageFigureVariant = "envelope" | "receipt" | "agent" | "index" | "status";

interface FigureRow {
  /** Annotation printed after the value, like a leader note on a plate. */
  note: string;
  key: string;
  value: string;
}

interface FigureSpec {
  fig: string;
  title: string;
  rows: FigureRow[];
  caption: string;
}

/** Static, sample-only content. No live data, no claims beyond what the page says. */
const SPECS: Record<PageFigureVariant, FigureSpec> = {
  envelope: {
    fig: "FIG · 02",
    title: "evidence envelope (sample)",
    rows: [
      { note: "what", key: "subject", value: "sha256:9f2c…e41a" },
      { note: "who", key: "signatures", value: "2 keys, listed apart" },
      { note: "when", key: "receipts", value: "settlement ×2" },
      { note: "seal", key: "digest", value: "sha256:b07d…31c9" },
    ],
    caption: "One portable envelope. Anyone can check it locally.",
  },
  receipt: {
    fig: "FIG · 03",
    title: "local verifier receipt (sample)",
    rows: [
      { note: "bytes", key: "subject", value: "pass" },
      { note: "signer", key: "artifact sig", value: "pass" },
      { note: "assembler", key: "envelope sig", value: "pass" },
      { note: "unknown", key: "adapter", value: "unknown" },
    ],
    caption: "Each check is reported on its own line, never one green tick.",
  },
  agent: {
    fig: "FIG · 04",
    title: "agent run envelope (sample)",
    rows: [
      { note: "profile", key: "claims", value: "org.fileonchain.agent/v1" },
      { note: "required", key: "runId", value: "run_8f3a…" },
      { note: "required", key: "agentId", value: "agent_52b1…" },
      { note: "hashed", key: "tool calls", value: "3, hash-only" },
    ],
    caption: "The run is sealed as hashes. Signed claims are assertions by the signer.",
  },
  index: {
    fig: "FIG · 05",
    title: "indexed anchor (sample)",
    rows: [
      { note: "lookup", key: "cid", value: "bafybei…fbzdi" },
      { note: "where", key: "system", value: "one or more" },
      { note: "proof", key: "tx hash", value: "0x4e1c…a9d0" },
      { note: "order", key: "block", value: "#18,402,991" },
    ],
    caption: "An indexer makes discovery fast. The anchor itself lives on the system.",
  },
  status: {
    fig: "FIG · 06",
    title: "integration status (sample)",
    rows: [
      { note: "first", key: "designed", value: "○" },
      { note: "", key: "testnet-deployed", value: "◐" },
      { note: "", key: "webapp-integrated", value: "◑" },
      { note: "last", key: "audited", value: "●" },
    ],
    caption: "A network is never described beyond its status.",
  },
};

/**
 * PageFigure: the annotated "FIG" plate from the home hero, reduced to a
 * server-rendered static card for interior page headers. Sample values
 * only; hidden below lg so phones keep a short, fast header.
 */
export const PageFigure = ({ variant }: { variant: PageFigureVariant }) => {
  const spec = SPECS[variant];
  return (
    <figure
      aria-label={`${spec.fig}: ${spec.title}`}
      className="hidden w-full max-w-sm shrink-0 animate-fade-up motion-reduce:animate-none lg:block"
      style={{ animationDelay: "200ms", animationFillMode: "backwards" }}
    >
      <div className="rounded-lg border border-border bg-surface-elevated p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          {spec.title}
        </p>
        <dl className="mt-3 space-y-2">
          {spec.rows.map((row) => (
            <div key={row.key} className="flex items-baseline gap-2 font-mono text-[11px]">
              <dt className="w-28 shrink-0 text-muted">{row.key}</dt>
              <dd className="min-w-0 flex-1 truncate text-foreground">{row.value}</dd>
              {row.note ? (
                <span
                  aria-hidden
                  className="shrink-0 text-[9px] uppercase tracking-[0.14em] text-primary"
                >
                  ← {row.note}
                </span>
              ) : null}
            </div>
          ))}
        </dl>
      </div>
      <figcaption className="mt-3 border-t border-border pt-2">
        <span className="font-mono text-[10px] tracking-[0.18em] text-muted">{spec.fig}</span>
        <span className="mt-1 block text-xs text-foreground">{spec.caption}</span>
      </figcaption>
    </figure>
  );
};

export default PageFigure;
