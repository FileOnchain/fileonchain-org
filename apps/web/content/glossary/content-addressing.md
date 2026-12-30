---
title: Content addressing
seo: What Is Content Addressing?
aliases: content-addressed storage
description: Content addressing names data by its hash instead of its location. Why a link cannot be quietly changed, where it is used, and the problem it leaves open.
answer: Content addressing means naming a piece of data by a hash of what it contains, instead of by where it is stored. The same data always has the same name, and changed data gets a new one.
related: /glossary/cid, /compare/fileonchain-vs-ipfs, /tools/cid-decoder, /glossary/multihash
updated: 2026-12-30
---

## Location or content?

| | Address by location | Address by content |
| --- | --- | --- |
| Example | `https://example.com/report.pdf` | A [CID](/glossary/cid) |
| Same address, new content | Possible at any time | Impossible in practice |
| Same content, two hosts | Two addresses | One address |
| Do you have to trust the host? | Yes | Not for integrity. Hash what you receive |

## Where you already use it

Git names every commit and file by a hash. Container images can be pulled by digest. IPFS and similar networks use CIDs. In each case you can take the data from any source and check it yourself.

## What it does not solve

- **Availability.** An address stays valid when nobody hosts the data any more. It just leads nowhere.
- **Updates.** A new version has a new address, so something else has to say which version is current.
- **Dates.** The name depends only on the content, so it cannot say when the content appeared.

## In an evidence envelope

The subject is identified by its SHA-256, and the evidence stays valid wherever the file moves. A [storage receipt](/glossary/storage-receipt) can add a location, but verification never depends on it.
