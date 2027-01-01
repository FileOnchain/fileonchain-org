# Publishing the `@fileonchain/*` packages to npm

Status on 2027-01-01: all 19 packages are published at `0.1.0`, under the
npm organization `fileonchain` (owner: `marcaurelebesner`).

## 1. Set the version and the READMEs

A published version can never be reused, even after an unpublish. Raise
`version` in every `packages/*/package.json` that changed, and in the
`McpServer` call in `packages/mcp/src/index.ts` when `@fileonchain/mcp`
moves. npm shows the README packed with each version, so correct it before
publishing.

## 2. Rehearse

From a clean checkout of `main`:

```bash
pnpm install --frozen-lockfile
pnpm --filter "./packages/*" build
pnpm --filter @fileonchain/protocol --filter @fileonchain/verify test
pnpm -r --filter "./packages/*" publish --dry-run
```

Always publish with pnpm, never `npm publish`: pnpm rewrites `workspace:^`
to real version ranges and swaps the `exports` from `src/*.ts` to `dist/`.

## 3. Publish

Publishing needs two-factor authentication. Check `npm whoami`, then run
this with a fresh code:

```bash
pnpm -r --filter "./packages/*" publish --otp <code>
```

Versions already on the registry are skipped, so a run that stops halfway
can be repeated with a new code. pnpm publishes from a clean, up-to-date
`main`; pass `--publish-branch <name>` for another branch.

## 4. Check

A new package can take several minutes to appear. Until then
`npm view` answers 404 or shows `0.0.0-stage`, a placeholder npm creates
itself. Do not publish again: `npm dist-tag ls <package>` shows the real
state sooner.

From an empty directory outside the repository:

```bash
npm view @fileonchain/sdk version
npx -y -p @fileonchain/verify fileonchain verify evidence.json
npx -y @fileonchain/mcp   # waits on stdin; stop it with Ctrl+C
```

The install commands on the site live in
`apps/web/src/lib/snippets/{install,cli,mcp}.ts`, tested by
`apps/web/test/snippets.test.ts`.
