/**
 * Install commands for the `@fileonchain/*` packages, shared by every
 * snippet on the site. The packages are not on npm, so each path builds
 * from the public repository. When they are published, change this file,
 * `cli.ts`, and `mcp.ts` to the npm commands: the full list of places is in
 * `docs/deploy/npm-publishing.md`.
 */

/** Clone the repository, then build one package and everything it depends on. */
export const buildFromRepo = (packageName: string): string =>
  `git clone https://github.com/FileOnchain/fileonchain-org
cd fileonchain-org
pnpm install
pnpm --filter "${packageName}..." build`;

/**
 * Install the SDK in another project from packed tarballs. npm resolves the
 * internal `@fileonchain/*` ranges against the other tarballs in the same
 * command, so they all have to be passed together.
 */
export const SDK_INSTALL_SNIPPET = `# Not on npm yet: build and pack from the repository
${buildFromRepo("@fileonchain/sdk")}
pnpm --filter "@fileonchain/sdk..." pack --pack-destination "$PWD/tarballs"

# Then, in your own project (adjust the path to the clone)
npm install ../fileonchain-org/tarballs/*.tgz
# EVM chains additionally need:       npm install viem
# Substrate chains additionally need: npm install @polkadot/api
# Solana chains additionally need:    npm install @solana/web3.js
# The other nine families are dependency-free.`;
