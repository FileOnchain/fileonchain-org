import type { Metadata } from "next";
import Link from "next/link";
import { CHAINS, CHAIN_FAMILIES, isStorageCapable } from "@fileonchain/sdk";
import { PageShell } from "@/components/layout/PageShell";
import { PageHeader } from "@/components/layout/PageHeader";
import PageJsonLd from "@/components/PageJsonLd";
import { Card } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import NetworkTable from "@/components/integrations/NetworkTable";
import { FAMILY_TRANSPORTS } from "@/lib/networks/families";
import { familyPath } from "@/lib/networks/pages";
import { pageMetadata } from "@/lib/seo";
import CodeBlock from "@/components/docs/CodeBlock";
import { MCP_CLAUDE_CODE_SNIPPET } from "@/lib/snippets/mcp";

export const metadata: Metadata = pageMetadata({
  title: "Supported Blockchains and Integrations",
  description:
    "Which blockchains can FileOnChain anchor and store files on? See the current status of every network, plus planned agent-framework integrations.",
  path: "/integrations",
  socialDescription:
    "Storage and settlement systems with their real integration status, plus planned agent-framework and observability integrations.",
});

/* ------------------------------------------------------------------ */
/* Registry-driven network tables                                      */
/* ------------------------------------------------------------------ */

const STORAGE_SYSTEMS = CHAINS.filter(isStorageCapable);
const SETTLEMENT_SYSTEMS = CHAINS.filter((chain) => !isStorageCapable(chain));

const PLANNED_AGENT_FRAMEWORKS = [
  {
    name: "OpenAI Agents",
    body: "Seal run outputs and tool-call digests straight from an agent-framework hook.",
  },
  {
    name: "MCP",
    body: "The FileOnChain MCP server already anchors via the hosted API; profile-aware sealing of MCP tool activity is next.",
  },
] as const;

const DEVELOPER_TOOLING = [
  {
    name: "Share links & status badge",
    href: "/docs#share",
    status: "Available",
    variant: "success",
    body: "A /verify?url= link reproduces the report in the reader's browser and carries a social card painted from the verifier's result; /api/badge?url= is an SVG whose text is the offline verifier's status for the envelope at that URL. Never a single green \u201cverified\u201d.",
  },
  {
    name: "MCP server",
    href: "/docs#mcp",
    status: "Available",
    variant: "success",
    body: "A stdio MCP server for Claude Code, Cursor, and other MCP clients. A Cloud + SDK integration, not part of the protocol: verify_evidence runs the local verifier in-process with no key; the anchoring tools spend account credits through the hosted API.",
  },
  {
    name: "GitHub Action: seal a release",
    href: "https://github.com/FileOnchain/fileonchain-org/tree/main/.github/actions/seal-release",
    status: "Starter",
    variant: "info",
    body: "Hashes release artifacts into a manifest, seals it with the reference SDK, attaches the envelope to the GitHub Release, and appends the badge to the notes. Runs on this repository's own releases; not on the Marketplace, and it installs the SDK from the monorepo because the packages are not on npm yet.",
  },
] as const;

const PLANNED_OBSERVABILITY = [
  {
    name: "OpenTelemetry",
    body: "Reference and hash exported spans as trace claims — the trace stays in your collector; its digest travels in the envelope.",
  },
  {
    name: "Langfuse",
    body: "Import a trace by reference and digest, per the Agent Evidence Profile's traceRefs.",
  },
  {
    name: "LangSmith",
    body: "Same referenced/hashed trace import — evidence about the run, never a copy of it.",
  },
] as const;

/**
 * /integrations — the honest status page, generated from the chain registry
 * (packages/utils/src/chains.ts), never from marketing copy. Storage systems
 * can hold the bytes; settlement systems fix a hash in time. Agent-framework
 * and observability integrations are listed as exactly what they are: planned.
 */
const IntegrationsPage = () => (
  <PageShell size="wide" padding="lg" atmosphere>
    <PageJsonLd path="/integrations" type="CollectionPage" />
    <PageHeader
      className="mb-8"
      figure="status"
      index="10"
      kicker="Integrations"
      title="Every system, with its real status"
      lede="This page is generated from the chain registry — the same flags the SDK and the anchoring API enforce. A network is never described beyond its integration status, and planned integrations are labeled planned."
    />

    <section>
      <h2 className="text-lg font-semibold">Storage systems</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        Networks whose transactions can carry chunk bytes — where an artifact&apos;s content can
        optionally live on-chain. Storage is always an explicit opt-in; hash-only evidence is the
        default.
      </p>
      <NetworkTable chains={STORAGE_SYSTEMS} label="Storage systems" />
    </section>

    <section className="mt-10">
      <h2 className="text-lg font-semibold">Settlement systems</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        Networks where a hash or Merkle root is fixed in time for the system&apos;s ordinary
        transaction fee. Each settlement receipt is an independent, system-native attestation —
        several of them make the evidence portable, not &ldquo;more proven.&rdquo;
      </p>
      <NetworkTable chains={SETTLEMENT_SYSTEMS} label="Settlement systems" />
    </section>

    <section className="mt-10">
      <h2 className="text-lg font-semibold">By network family</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        How each family writes an anchor, what fits in one transaction, and which of its networks are open.
      </p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {CHAIN_FAMILIES.map((family) => (
          <li key={family}>
            <Link
              href={familyPath(family)}
              className="inline-block rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-foreground transition-colors duration-base hover:border-primary/50 hover:text-primary"
            >
              {FAMILY_TRANSPORTS[family].name}
            </Link>
          </li>
        ))}
      </ul>
    </section>

    <section className="mt-10">
      <h2 className="text-lg font-semibold">Agent frameworks</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        Planned integrations that seal evidence from inside agent runtimes, per the{" "}
        <Link href="/agent-evidence" className="text-primary underline underline-offset-2">
          Agent Evidence Profile
        </Link>
        .
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {PLANNED_AGENT_FRAMEWORKS.map((item) => (
          <Card key={item.name} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-medium">{item.name}</h3>
              <Badge variant="warning" size="sm">
                Planned
              </Badge>
            </div>
            <p className="mt-2 text-sm text-muted">{item.body}</p>
          </Card>
        ))}
      </div>
    </section>

    <section className="mt-10">
      <h2 className="text-lg font-semibold">Developer tooling</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        Surfaces that carry an envelope&apos;s verifier result somewhere else — a README, a
        release note, a timeline. Each one repeats the local verifier&apos;s status word for word.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {DEVELOPER_TOOLING.map((item) => (
          <Card key={item.name} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-medium">
                <Link href={item.href} className="hover:text-primary hover:underline underline-offset-2">
                  {item.name}
                </Link>
              </h3>
              <Badge variant={item.variant} size="sm">
                {item.status}
              </Badge>
            </div>
            <p className="mt-2 text-sm text-muted">{item.body}</p>
          </Card>
        ))}
      </div>
      <p className="mt-4 max-w-[70ch] text-sm text-muted">
        Build the MCP server and add it to Claude Code (Cursor and other clients take the same
        command as an <code className="font-mono text-xs">mcpServers</code> entry):
      </p>
      <CodeBlock className="mt-3" title="terminal" language="sh" code={MCP_CLAUDE_CODE_SNIPPET} />
    </section>

    <section className="mt-10">
      <h2 className="text-lg font-semibold">Observability platforms</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        FileOnChain complements tracing systems rather than replacing them: traces are imported
        by reference and digest — the observability platform stays the system of record.
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {PLANNED_OBSERVABILITY.map((item) => (
          <Card key={item.name} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-medium">{item.name}</h3>
              <Badge variant="warning" size="sm">
                Planned
              </Badge>
            </div>
            <p className="mt-2 text-sm text-muted">{item.body}</p>
          </Card>
        ))}
      </div>
    </section>
  </PageShell>
);

export default IntegrationsPage;
