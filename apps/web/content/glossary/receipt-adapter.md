---
title: Receipt adapter
seo: What Is a Receipt Adapter?
aliases: adapter
description: A receipt adapter tells a verifier how to read one kind of receipt, such as an EVM anchor. Unknown adapters are reported as unknown and never failed.
answer: A receipt adapter is the part of a verifier that knows how to read and check one kind of receipt. Each receipt names its adapter, so new networks can be added without changing the envelope format.
related: /blog/an-unknown-adapter-is-not-a-failure, /glossary/settlement-receipt, /integrations, /protocol
updated: 2026-12-23
---

## Built into the reference verifier

| Adapter | Reads |
| --- | --- |
| `fileonchain-evm-anchor/v1` | Anchors on EVM networks. Can confirm them online |
| `fileonchain-anchor/v1` | Anchors on other families. Gives an explorer link |
| `fileonchain-storage/v1` | Where a copy of the file lives |
| `fileonchain-merkle/v1` | Membership in a batch |

Older adapters whose names end in `-legacy/v1` keep earlier evidence readable.

## When the verifier does not know an adapter

It reports the receipt as `unknown` and keeps going. A missing adapter means this copy of the verifier cannot read the receipt. It says nothing against the receipt.
