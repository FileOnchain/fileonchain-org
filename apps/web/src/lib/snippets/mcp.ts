import { buildFromRepo } from "@/lib/snippets/install";

/**
 * MCP install snippets for `@fileonchain/mcp`, shared by the homepage
 * quickstart, /docs, /agent-evidence and /integrations so the four never
 * drift apart. Client-safe: plain string constants, no server imports.
 * The package is not on npm, so the server runs from a built clone.
 *
 * The MCP server is a FileOnChain Cloud + reference-SDK integration, not
 * part of the Evidence Protocol. Every surface that shows these snippets
 * must say so; the local `verify_evidence` tool runs the same in-process
 * verifier as the CLI, and only the anchoring tools need an API key.
 */

/** Build the server from the repository, then register it with the Claude Code CLI. */
export const MCP_CLAUDE_CODE_SNIPPET = `# Not on npm yet: build it from the repository
${buildFromRepo("@fileonchain/mcp")}

claude mcp add fileonchain -- node "$PWD/packages/mcp/dist/index.js"`;

/**
 * `mcpServers` entry for Cursor, Claude Desktop, and other JSON-configured
 * clients. The path is a placeholder for the built clone.
 */
export const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "fileonchain": {
      "command": "node",
      "args": ["/absolute/path/to/fileonchain-org/packages/mcp/dist/index.js"],
      "env": { "FILEONCHAIN_API_KEY": "\${FILEONCHAIN_API_KEY}" }
    }
  }
}`;

/**
 * The compact form for the homepage tab: the Claude Code setup, the
 * Cursor config, and the first thing to try. `verify_evidence` needs no
 * key; `FILEONCHAIN_API_KEY` is only for the Cloud-backed anchoring tools.
 */
export const MCP_QUICKSTART_SNIPPET = `# Claude Code
${MCP_CLAUDE_CODE_SNIPPET}

# Cursor / Claude Desktop: add to mcp.json
${MCP_CONFIG_SNIPPET}

# Then ask your agent to call verify_evidence on evidence.json.
# No key needed for verification; FILEONCHAIN_API_KEY only unlocks anchor_cid.`;
