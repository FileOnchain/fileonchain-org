---
title: Anchoring
seo: What Is Blockchain Anchoring?
aliases: blockchain anchoring, anchor
description: Anchoring writes a file's hash into a public blockchain transaction so the file can be shown to have existed by that block's time. What is written, and cost.
answer: Anchoring means writing a file's hash or CID into a public blockchain transaction. The file stays with you. Later, anyone can compare the file with the recorded value and see that it existed by that block's time.
related: /guides/prove-a-file-existed-on-a-date, /glossary/settlement-receipt, /integrations, /tools/storage-calculator
updated: 2026-12-30
---

## What gets written

The same small JSON message is used on every network:

```json
{"p":"fileonchain","v":1,"op":"anchor","cid":"bafy…"}
```

Only the way it travels changes. Autonomys uses a remark, Solana a memo, EVM networks a contract event, and Cardano transaction metadata. One indexer can therefore read them all.

## What it costs

You pay the network's ordinary transaction fee, or use account credits and let FileOnChain send the transaction. There is no FileOnChain token.

## Anchoring or storing?

Anchoring records a fingerprint. [Storing a file on chain](/guides/store-a-file-on-chain) writes the bytes themselves, takes many more transactions for a large file, and makes the content public.

## What it does not show

This is a form of [proof of existence](/glossary/proof-of-existence). The block time is the latest moment the file could have come into existence. The file may be older. Anchoring says nothing about who made it or whether it is accurate.
