---
title: Merkle root
seo: What Is a Merkle Root?
aliases: Merkle tree, Merkle proof
description: A Merkle root is one hash that stands for a whole list of files. Record it once, then prove any single file with a short proof. How FileOnChain builds it.
answer: A Merkle root is a single hash that stands for a whole list of items. Items are hashed in pairs, then the results are hashed in pairs, until one value is left. Recording that value once covers every item in the list.
related: /glossary/inclusion-receipt, /guides/timestamp-many-files-at-once, /blog/an-inclusion-receipt-carries-one-leafs-path, /protocol
updated: 2026-12-30
---

## Example with three files

```text
            root
           /    \
       node      C
      /    \
     A      B
```

To prove A, you need the hashes of B and C's leaf. With A's own digest they rebuild the root. C has no partner on its level, so it moves up unchanged.

## How big a proof gets

| Files in the list | Hashes in one proof, at most |
| --- | --- |
| 10 | 4 |
| 1,000 | 10 |
| 10,000 | 14 |
| 1,000,000 | 20 |

## Rules in the Evidence Protocol

- Leaves and inner nodes are hashed with different prefixes (`0x00` and `0x01`), so a node cannot be passed off as a file.
- A lone node is promoted, never paired with itself. Pairing it with itself would let two different lists share one root.
- The tree's size is part of the proof.

The [Merkle tree calculator](/tools/merkle-tree) applies these rules to a list you paste, and shows the proof for any item.

These follow the scheme in [RFC 9162](https://www.rfc-editor.org/rfc/rfc9162), used by Certificate Transparency.

## What a root does not show

A root on its own shows nothing about time. It has to be recorded somewhere dated, through a [settlement receipt](/glossary/settlement-receipt).
