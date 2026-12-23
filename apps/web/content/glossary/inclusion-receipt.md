---
title: Inclusion receipt
seo: What Is an Inclusion Receipt?
aliases: inclusion proof
description: An inclusion receipt shows that one file's hash is part of a larger batch recorded under a single Merkle root, without revealing the other files.
answer: An inclusion receipt shows that one file's hash belongs to a batch that was recorded under a single Merkle root. It carries a short list of hashes that leads from the file to the root, and it does not reveal the other files.
related: /glossary/merkle-root, /blog/an-inclusion-receipt-carries-one-leafs-path, /guides/timestamp-many-files-at-once, /glossary/settlement-receipt
updated: 2026-12-23
---

## When you need one

When you seal many files at once and record only one value on a network. Each file then needs its own link to that value.

## What it contains

The root, the file's position, the number of files in the batch, and the proof hashes. A batch of 1,000 files needs at most 10 hashes per file, and 1,000,000 files need at most 20.

## Two checks, not one

1. **Does the path lead to the root?** This runs offline. If it does not, the check fails.
2. **Was the root recorded anywhere?** The verifier passes the line only when a confirmed [settlement receipt](/glossary/settlement-receipt) in the same envelope carries the same root. Otherwise it reports `unknown`.

The second check matters because anyone can build a tree and publish a matching path. Only an outside record shows the root existed at a given time.
