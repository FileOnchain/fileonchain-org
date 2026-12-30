# Publishing the `@fileonchain/*` packages to npm

Status on 2026-12-30: **nothing is published**. All 19 packages return 404
on the registry, and the registry answers `Scope not found` for
`@fileonchain`, the same answer it gives for a name nobody registered. Treat
the scope as unclaimed until the project's npm organization exists.

Until the packages are published, every install snippet builds from the
repository.

## 1. Claim the scope (owner, once)

1. Sign in on <https://www.npmjs.com> with two-factor authentication on.
2. Create the free organization `fileonchain` at
   <https://www.npmjs.com/org/create>. If the name is refused, someone else
   holds it: stop, and settle that before publishing anything.
3. `npm login`, then `npm whoami` and `npm org ls fileonchain` to confirm
   the account is a member.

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

```bash
pnpm -r --filter "./packages/*" publish
```

Versions already on the registry are skipped, so a run that stops halfway
can be repeated. A published version can never be reused, even after an
unpublish.

## 4. Check, then switch the snippets

From an empty directory outside the repository:

```bash
npm view @fileonchain/sdk version
npx -y -p @fileonchain/verify fileonchain verify evidence.json
npx -y @fileonchain/mcp   # waits on stdin; stop it with Ctrl+C
```

Then replace the from-repository path with the npm commands in:

- `apps/web/src/lib/snippets/install.ts`, `cli.ts`, and `mcp.ts` (all the
  snippets on the site), with `apps/web/test/snippets.test.ts`
- the sentences around them: `components/DeveloperQuickstart.tsx`,
  `app/docs/page.tsx`, `app/agent-evidence/page.tsx`,
  `app/integrations/page.tsx`, `app/changelog/page.tsx`
- `packages/{sdk,mcp,protocol,agent-profile}/README.md`
- whatever `git grep -n "on npm"` still finds, including the guides, the
  comparison page, the seal-release action, and `docs/architecture/packages.md`
