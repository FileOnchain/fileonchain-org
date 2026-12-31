import { randomUUID } from "node:crypto";
import path from "node:path";
import type { NextConfig } from "next";
import webpack from "webpack";

// One id per build, inlined into BOTH bundles at build time: the client
// keeps the id it was built with while `/api/version` serves the id of the
// currently deployed build — a mismatch is what triggers the "new version
// available" refresh toast (components/VersionWatcher.tsx). Prefer the
// commit SHA so redeploys of identical code don't prompt a refresh.
const buildId =
  process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? randomUUID();

const nextConfig: NextConfig = {
  generateBuildId: () => buildId,
  env: {
    NEXT_PUBLIC_BUILD_ID: buildId,
  },
  // `/guides/<slug>.md` and friends: the content pages as plain Markdown,
  // rendered by `app/md/[kind]/[slug]/route.ts`. Before the file system, so
  // the `[slug]` pages do not answer first with a 404.
  rewrites: async () => ({
    beforeFiles: [
      {
        source: "/:kind(guides|compare|glossary|blog)/:slug([a-z0-9-]+)\\.md",
        destination: "/md/:kind/:slug",
      },
    ],
    afterFiles: [],
    fallback: [],
  }),
  // `/changelog` and its feed read the repository CHANGELOG.md (two
  // directories up) at build time; `/blog`, its posts, its feed, and the
  // sitemap read `content/blog/*.md`; the guides, comparisons, and glossary
  // read their folders under `content/`; `/llms-full.txt` also inlines the
  // specs under the repo's `docs/`. All are prerendered, so the files are
  // only needed by the build; the trace includes are belt and braces for
  // the routes Next still emits as server functions.
  outputFileTracingIncludes: {
    "/changelog": ["../../CHANGELOG.md"],
    "/changelog/feed.xml": ["../../CHANGELOG.md"],
    "/blog": ["./content/blog/*.md"],
    "/blog/[slug]": ["./content/{guides,compare,glossary,blog}/*.md"],
    "/blog/feed.xml": ["./content/blog/*.md"],
    "/guides": ["./content/guides/*.md"],
    "/guides/[slug]": ["./content/{guides,compare,glossary,blog}/*.md"],
    "/compare": ["./content/compare/*.md"],
    "/compare/[slug]": ["./content/{guides,compare,glossary,blog}/*.md"],
    "/glossary": ["./content/glossary/*.md"],
    "/glossary/[slug]": ["./content/{guides,compare,glossary,blog}/*.md"],
    "/sitemap.xml": ["./content/**/*.md", "../../CHANGELOG.md"],
    "/md/[kind]/[slug]": ["./content/**/*.md"],
    "/llms.txt": ["./content/**/*.md"],
    "/llms-full.txt": [
      "./content/**/*.md",
      "../../docs/protocol/evidence-protocol.md",
      "../../docs/profiles/agent-evidence-v1.md",
      "../../docs/integrations/status.md",
    ],
  },
  // Browsers and crawlers request `/favicon.ico` at the root whatever the
  // icon links say; the file lives under `public/favicon/`, so without this
  // the root path is a 404.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/favicon/favicon.ico" }];
  },
  // The SDK packages are consumed straight from their TypeScript sources in
  // the workspace, so every package the @fileonchain/sdk umbrella re-exports
  // must be listed here too.
  transpilePackages: [
    "@fileonchain/sdk",
    "@fileonchain/utils",
    "@fileonchain/protocol",
    "@fileonchain/agent-profile",
    "@fileonchain/verify",
    "@fileonchain/api",
    "@fileonchain/sdk-evm",
    "@fileonchain/sdk-substrate",
    "@fileonchain/sdk-solana",
    "@fileonchain/sdk-aptos",
    "@fileonchain/sdk-cosmos",
    "@fileonchain/sdk-sui",
    "@fileonchain/sdk-starknet",
    "@fileonchain/sdk-near",
    "@fileonchain/sdk-tron",
    "@fileonchain/sdk-cardano",
    "@fileonchain/sdk-ton",
    "@fileonchain/sdk-hedera",
  ],
  // Next.js 16 enables Turbopack by default; the existing webpack config
  // below is kept for `--webpack` builds but Turbopack needs its own alias
  // for the auto-dag-data encryption subpath (see the turbopack block).
  turbopack: {
    resolveAlias: {
      // Stub the encryption subpath with the empty module for the browser
      // bundle. The real module pulls in @peculiar/webcrypto -> node:crypto
      // at module-evaluation time, which Turbopack cannot ship to the
      // client. The uploader never exercises encryption.
      "@autonomys/auto-dag-data/dist/encryption/index.js": {
        browser: path.resolve(__dirname, "src/utils/empty-module.ts"),
      },
    },
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // The client bundle is fed by packages that reach for Node built-ins
      // (e.g. @autonomys/auto-dag-data -> @peculiar/webcrypto -> node:crypto).
      // Stub them so the browser bundle doesn't choke.
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        crypto: false,
        stream: false,
        process: false,
      };

      // auto-dag-data's barrel re-exports an "encryption" subpath that imports
      // @peculiar/webcrypto, which in turn pulls in `node:crypto`. The uploader
      // never exercises encryption, so we strip the subpath from the client
      // bundle instead of trying to polyfill Node built-ins. Just ignoring
      // `@peculiar/webcrypto` is not enough — encryption/index.js itself calls
      // `new Crypto()` at module top level, so we replace the whole module
      // with an empty stub.
      config.plugins = [
        ...(config.plugins ?? []),
        new webpack.NormalModuleReplacementPlugin(
          /@autonomys[\\/]auto-dag-data[\\/]dist[\\/]encryption[\\/]index\.js$/,
          path.resolve(__dirname, "src/utils/empty-module.ts")
        ),
        // Defense in depth: if a transitive import slips past the
        // replacement above, keep `@peculiar/webcrypto` itself out of the
        // client bundle as well.
        new webpack.IgnorePlugin({ resourceRegExp: /@peculiar\/webcrypto/ }),
      ];
    }
    return config;
  },
};

export default nextConfig;