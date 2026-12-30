---
title: FileOnChain vs Arweave
seo: FileOnChain vs Arweave
description: Arweave stores the file itself for a one-time fee and makes it public. FileOnChain records a file's hash and keeps the file with you. When to use each.
answer: Use Arweave when the file should be public and stay available for a very long time. Use FileOnChain when you need to show that a file existed, has not changed, or was signed, and the file itself should stay with you. Arweave is a storage network, and FileOnChain is a format for evidence that can point to a stored copy.
related: /guides/store-a-file-on-chain, /compare/fileonchain-vs-ipfs, /glossary/hash-only-evidence, /tools/storage-calculator
updated: 2026-12-30
---

## Side by side

| | Arweave | FileOnChain |
| --- | --- | --- |
| Main job | Keep public data available for the long term | Record evidence about a file |
| What goes on the network | The file | Its hash or CID. The bytes only if you opt in |
| File can stay private | Only if you encrypt it before uploading | Yes. By default the file never leaves your device |
| How you pay | Once, in advance, for long-term storage | A network fee per transaction, or account credits |
| How cost grows | With file size | Not at all for a hash. With file size if you store the bytes |
| Records a date | Yes, the block that accepted the data | Yes, the block that recorded the hash |
| Networks | Arweave | Autonomys and Solana mainnets open today, plus testnets |
| Can hold claims and several signatures | Not in the storage format itself | Yes, in the evidence envelope |

Arweave details come from its [protocol overview](https://docs.arweave.org/developers/development/protocol) and the ar.io page [What is Arweave?](https://docs.ar.io/learn/what-is-arweave), read in December 2026. The second one explains the pricing: the fee is based on 200 years of storage for 20 replicas, and most of it goes into a fund that pays storage providers over time.

## Choose Arweave if

- The file is meant to be public: a website, an artwork, an open dataset, an archive.
- You want to pay once and not manage hosting.
- People need to download the file years from now without asking you.

## Choose FileOnChain if

- The file is confidential, or you might have to delete it one day. A public permanent copy cannot be taken back.
- The file is large and only its integrity matters. A hash costs the same for 1 KB and 1 TB.
- You need to record who signed, what was claimed, and when, in one document that others can check.

## Storage through FileOnChain

FileOnChain can also write file bytes to a network, with Autonomys as the suggested one. The [storage guide](/guides/store-a-file-on-chain) covers when that makes sense. It is an option for keeping bytes next to their evidence, and it is not a gateway or a hosting service. The file can be read back only while the network's history is available.

There is no Arweave adapter in FileOnChain today.

## Use both

Upload the public file to Arweave, then seal the same file with FileOnChain and use the **Link existing copy** option on the [upload page](/upload-file) to add its address. The evidence then carries the hash, the date, any signatures, and a pointer to the copy. The hash still works if the link ever stops.
