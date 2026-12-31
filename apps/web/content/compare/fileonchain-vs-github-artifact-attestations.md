---
title: FileOnChain vs GitHub artifact attestations
seo: FileOnChain vs GitHub Attestations
description: GitHub attestations link a build to its repository and workflow. FileOnChain seals any file with claims and public receipts. Which fits your release, or both.
answer: Use GitHub artifact attestations to show that a release was built by a specific workflow in a specific repository. Use FileOnChain when the file was not built in GitHub Actions, when people outside GitHub sign off on it, or when you want a record on public blockchains. For most open-source releases, attestations are the right first step.
related: /compare/fileonchain-vs-sigstore, /guides/seal-a-github-release, /guides/verify-an-evidence-package-offline, /glossary/data-provenance
updated: 2026-12-30
---

## Side by side

| | GitHub artifact attestations | FileOnChain |
| --- | --- | --- |
| Question it answers | Where and how was this built? | What was sealed, by which keys, and when? |
| Works for | Files and container images built in GitHub Actions | Any file, from any system |
| Identity | The workflow, repository, and commit | The key only. A stated identity is reported as `unknown` |
| Signing | Sigstore, with no key to manage | A key you hold, or no signature |
| Public record | A transparency log, for public repositories | Transactions on public networks |
| How you check it | `gh attestation verify` | The browser verifier or the open-source CLI |
| SLSA level | v1.0 Build Level 2 by itself, Level 3 with reusable workflows | None claimed |
| Private repositories | Need GitHub Enterprise Cloud, and get no public log entry | No difference. FileOnChain does not read your repository |
| Setup | One workflow step | One [starter workflow step](/guides/seal-a-github-release) |

GitHub details come from its pages on [artifact attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations) and [how to use them](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations), read in December 2026.

## Choose GitHub attestations if

- You build in GitHub Actions and publish binaries, packages, or images.
- Your users ask whether a file really came from your source code. This is exactly what an attestation answers, and a FileOnChain envelope does not.
- A customer asks for SLSA provenance.

## Choose FileOnChain if

- The file was made somewhere else: a report, a dataset, a contract, an [AI agent's output](/agent-evidence).
- Someone other than the build system has to approve it, and their signature should travel with the file.
- You want evidence that does not depend on one company's service staying online.

## Use both on one release

1. Add GitHub's attestation step after the build, so users can check the origin.
2. Write the release files into a checksum list and [seal the list](/guides/seal-a-github-release).

The attestation covers where the build came from. The envelope covers the full set of files, with a dated public record if you anchor it.

## What neither one shows

That the software is safe. GitHub's documentation says so about attestations, and the same is true here. A sealed file with a bug in it is still a file with a bug.
