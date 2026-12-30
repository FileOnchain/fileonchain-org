---
title: CID
seo: What Is a CID (Content Identifier)?
aliases: content identifier
description: A CID is an address made from a file's content instead of its location. How it differs from a SHA-256 hash, and why a CID alone proves no date.
answer: A CID, or content identifier, is an address worked out from what a file contains instead of where it is stored. The same content processed with the same settings gives the same CID, whoever computes it.
related: /explorer, /compare/fileonchain-vs-ipfs, /glossary/sha-256-digest, /glossary/anchoring
updated: 2026-12-30
---

## What it looks like

FileOnChain uses CID version 1 in base32, a lowercase string that starts with `b`:

```text
bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi
```

You can look one up in the [explorer](/explorer) to see which networks recorded it, or take it apart in the [CID decoder](/tools/cid-decoder).

## Why it does not match the file's SHA-256

A CID wraps a hash, as a [multihash](/glossary/multihash), with details about the hash type and the data format. Larger files are split into blocks first, and the CID describes the block structure. Different chunk settings give a different CID for the same file. The [IPFS documentation](https://docs.ipfs.tech/concepts/content-addressing/) covers this in detail.

For comparing two copies of a file, use the [SHA-256 digest](/glossary/sha-256-digest). For finding content on a network, use the CID.

## Where FileOnChain uses it

Every on-chain entry names a CID. Folders work the same way as files: the CID of the folder's root covers everything inside.

## What it does not show

A CID has no date and no author. Anyone with the file can compute it at any time. It becomes evidence of time only once it is [anchored](/glossary/anchoring).
