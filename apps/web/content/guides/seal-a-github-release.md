---
title: How to add verifiable evidence to a GitHub release
seo: Seal a GitHub Release With Evidence
description: Add one workflow step that hashes your release files, seals them in an evidence envelope, attaches it to the GitHub Release, and adds a status badge.
answer: Add the FileOnChain seal-release action to a workflow that runs when you publish a release. It hashes your build files into one manifest, seals the manifest in an evidence envelope, verifies the result, and attaches both files to the release with a badge that readers can click to check it themselves.
updated: 2026-12-30
related: /compare/fileonchain-vs-github-artifact-attestations, /compare/fileonchain-vs-sigstore, /guides/timestamp-many-files-at-once, /guides/verify-an-evidence-package-offline, /docs
---

## Before you start

The action is a starter. It is not on the GitHub Marketplace, and it installs the SDK from the FileOnChain repository on each run because the packages are not on npm yet. That adds about a minute on a hosted runner. Expect its inputs to change, and pin a commit if you need stability.

It runs on this project's own [releases](https://github.com/FileOnchain/fileonchain-org/releases).

## The workflow

```yaml
on:
  release:
    types: [published]

permissions:
  contents: write

jobs:
  seal:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # build your artifacts here
      - uses: FileOnchain/fileonchain-org/.github/actions/seal-release@main
        with:
          files: |
            dist/*.tgz
            dist/checksums.txt
          signing-key: ${{ secrets.FILEONCHAIN_SIGNING_KEY }}
```

`contents: write` is there so the job can attach files and edit the release notes.

## Add a signing key

The `signing-key` input is optional. Without it, the envelope shows integrity only and verifies as `valid-with-warnings`. With it, the envelope carries an [artifact signature](/glossary/artifact-signature) over the manifest and an [envelope signature](/glossary/envelope-signature) over the finished document.

1. Generate a key: `openssl rand -hex 32`.
2. Save it as a repository secret named `FILEONCHAIN_SIGNING_KEY`.
3. Publish the matching public key somewhere your users already trust, such as your README or your website. The signature proves the key. Your users need another way to know the key is yours.

## What appears on the release

- `fileonchain-release-manifest.json` lists the name, SHA-256 digest, and size of every file, with the repository, tag, and commit.
- `fileonchain-evidence.json` is the envelope whose subject is that manifest.
- A badge in the notes shows the verifier's exact status and links to the full report. The verifier runs again each time the badge is fetched.

## How your users check a download

1. Click the badge to open the report, or run `verify fileonchain-evidence.json --artifact fileonchain-release-manifest.json` with the [command-line verifier](/guides/verify-an-evidence-package-offline).
2. Hash the file they downloaded and find that digest in the manifest. The [file hash checker](/tools/file-hash) does this without uploading the file.

Both steps are needed. The first shows the manifest is the one that was sealed. The second shows the download is one of the files it lists.

## What it does not cover

The action does not write to a blockchain, so the envelope has no [settlement receipt](/glossary/settlement-receipt) and no independent date. If the date matters, also [seal the manifest](/guides/prove-a-file-existed-on-a-date) on a public network.

Sealing records what you published. It does not show that the build was clean, that the source had no vulnerability, or that the release is safe to run. If you need signatures tied to a CI identity, [Sigstore](/compare/fileonchain-vs-sigstore) does that, and the two can sit side by side on one release.
