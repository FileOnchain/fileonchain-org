---
title: FileOnChain vs Sigstore
seo: FileOnChain vs Sigstore
description: Sigstore signs software with short-lived keys tied to an identity. FileOnChain seals any artifact with claims and multi-network receipts. When to use each.
answer: Use Sigstore to sign software. It ties each signature to an email or CI identity without long-lived keys, and package tools already understand it. Use FileOnChain when the subject is not a package, when the evidence needs claims and approvals, or when you want records on public blockchains.
related: /compare/fileonchain-vs-github-artifact-attestations, /guides/seal-a-github-release, /glossary/envelope-signature, /compare/fileonchain-vs-c2pa, /guides/verify-an-evidence-package-offline
updated: 2026-12-30
---

## Side by side

| | Sigstore | FileOnChain |
| --- | --- | --- |
| Built for | Release files, container images, binaries, and SBOMs | Any artifact: files, datasets, releases, agent runs |
| Keys | Short-lived, discarded after one signing | Keys you hold: ed25519 or an EVM wallet |
| Identity | A certificate binds the key to an OpenID Connect identity | The key only. A stated identity is reported as `unknown` |
| Public record | Rekor, an append-only transparency log | Transactions on public networks |
| Who runs the record | The Sigstore community, under the OpenSSF | The validators of each network |
| Portable file | A Sigstore bundle | An evidence envelope |
| Claims about the artifact | Through separate attestation formats | Inside the envelope, under a namespace |
| Cost | Free public service | Network fee or account credits. Hashing and signing alone are free |
| Ecosystem | Established, with wide tool support | Young. One starter GitHub Action |

Sigstore details come from its [overview](https://docs.sigstore.dev/about/overview/), [Rekor page](https://docs.sigstore.dev/logging/overview/), and [bundle format](https://docs.sigstore.dev/about/bundle/), read in December 2026.

## Choose Sigstore if

- You publish packages or container images. For most open-source projects this is the right default.
- You do not want to look after a signing key.
- Your users need to check that a release came from a specific repository or workflow.

## Choose FileOnChain if

- You are recording something that is not a build artifact, such as a report, a dataset, or an [agent run](/agent-evidence).
- Different people sign for different things. An [artifact signature](/glossary/artifact-signature) covers the subject and an [envelope signature](/glossary/envelope-signature) covers the assembled document.
- You want the record on systems with no single operator.

## Use both on one release

Sign the packages with Sigstore, then list the packages and their Sigstore bundles in a manifest and seal it. The [release guide](/guides/seal-a-github-release) covers the sealing step. A user can check the build identity with Cosign and the full file list with the FileOnChain verifier.

## The difference that matters most

Sigstore answers "did this come from the identity I expect?" FileOnChain does not answer that. Its verifier shows which key signed, and you decide whether you know that key. If identity is your main question, start with Sigstore.
