---
title: FileOnChain vs IPFS
seo: FileOnChain vs IPFS: Storage or Evidence?
description: IPFS moves files by content address but does not record time or keep files alive by itself. FileOnChain records evidence. How they differ and combine.
answer: IPFS is a way to fetch files by their content. FileOnChain is a way to show that a file existed, has not changed, and was signed. An IPFS address tells you whether you received the right bytes. It carries no date and no signature, and the file stays available only while someone keeps hosting it.
related: /compare/fileonchain-vs-arweave, /glossary/cid, /guides/store-a-file-on-chain, /glossary/storage-receipt, /tools/storage-calculator
updated: 2026-12-30
---

## Side by side

| | IPFS | FileOnChain |
| --- | --- | --- |
| Main job | Fetch content from any node that has it | Record evidence about content |
| Identifies a file by | CID | SHA-256 digest, plus a CID where useful |
| Records a date | No | Yes, through settlement receipts |
| Records who signed | No | Yes, by key |
| Keeps the file available | Only while a node pins it | Only if you opt in to on-chain storage, and while that network's history is available |
| File can stay private | Data you add can be requested by other nodes | Yes. By default only hashes are published |
| Cost | Running a node or paying a pinning service | Network fee per transaction, or account credits |

IPFS details come from its documentation on [persistence](https://docs.ipfs.tech/concepts/persistence/) and [content identifiers](https://docs.ipfs.tech/concepts/content-addressing/), read in December 2026.

## A CID is not a timestamp

It is a common mix-up. A [CID](/glossary/cid) is worked out from the content, so anyone can produce the same one at any time. Holding a CID shows what the file is. It shows nothing about when it existed until the CID itself is written somewhere dated, such as a transaction.

A CID is also not the same string as the file's SHA-256. IPFS splits larger files into blocks and hashes the structure, so the two values will not match even though both depend on the same bytes.

## Choose IPFS if

- Many people need to download the file and you want any node to be able to serve it.
- You already run nodes or pay for pinning.
- Nobody will ask when the file existed or who approved it.

## Choose FileOnChain if

- You need to show a date, a signature, or an unchanged file later.
- The file is private and should never leave your systems.

## Use both

Pin the file on IPFS and give FileOnChain its address with the **Link existing copy** option on the [upload page](/upload-file). The evidence then carries the hash, the date, and a pointer to the copy. If the pin lapses, the evidence still verifies against any copy of the file you kept.
