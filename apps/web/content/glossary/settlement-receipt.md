---
title: Settlement receipt
seo: What Is a Settlement Receipt?
aliases: anchor receipt
description: A settlement receipt names a transaction on a public network that recorded a file's hash, which gives evidence an independent time. How it is checked.
answer: A settlement receipt names a transaction on a public network whose contents include a file's hash or CID. It gives the evidence a time that the producer did not write. The receipt is only a pointer until someone looks up the transaction.
related: /blog/a-settlement-receipt-names-a-transaction, /glossary/anchoring, /guides/prove-a-file-existed-on-a-date, /integrations
updated: 2026-12-23
---

## What it contains

A receipt names the system, the adapter that knows how to read it, and a payload with the transaction hash. It usually adds the block number and time.

```json
{
  "type": "settlement",
  "adapter": "fileonchain-anchor/v1",
  "system": "solana:mainnet",
  "payload": { "chainId": "solana:mainnet", "txHash": "…" }
}
```

## How far the verifier can check it

| Network | Offline | With `--online` |
| --- | --- | --- |
| EVM networks | `unknown` | Reads the transaction and compares its contents with the envelope |
| Autonomys, Solana, and other families | `unknown` | `unknown`, with an explorer link to check by hand |

A pass means the transaction was included and matches. Whether it is final is up to that network's own rules.

## Several receipts

One envelope can hold receipts from several networks. Each stands on its own, so the others still count if one network disappears. No network checks another.

## Not to be confused with

A payment receipt. Nothing is bought or paid out here. "Settlement" means the network has fixed a value in its history.
