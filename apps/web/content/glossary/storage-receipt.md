---
title: Storage receipt
seo: What Is a Storage Receipt?
description: A storage receipt says where a copy of the sealed file lives, or that none was stored. Integrity comes from the hash, so a dead link breaks nothing.
answer: A storage receipt records where a copy of the sealed file can be found, or states that no copy was stored. Integrity comes from the file's hash, so a dead link makes the file harder to find without breaking the evidence.
related: /glossary/hash-only-evidence, /blog/the-bytes-can-stay-where-they-are, /guides/store-a-file-on-chain, /compare/fileonchain-vs-ipfs
updated: 2026-12-23
---

## The three modes

| Mode | Where the bytes are | Verifier result |
| --- | --- | --- |
| `evidence-only` | With you. Nothing was stored | `pass` |
| `onchain-storage` | In transactions on a named network | `pass` when the address is well formed. Reading the file back needs that network's history |
| `external-storage` | At an address you host or use, such as IPFS or a web server | `unknown`, because availability depends on the host |

An envelope can also have no storage receipt at all. It is still valid.

## What a pass means here

For on-chain storage, the check looks at the address. It does not download the file. To know a copy is good, fetch it and hash it against the subject's digest.
