---
title: FileOnChain vs RFC 3161 timestamping
seo: Blockchain vs RFC 3161 Timestamping
description: RFC 3161 relies on a trusted authority to sign the time. Blockchain anchoring relies on a public network. Compare trust, cost, privacy, and acceptance.
answer: With RFC 3161, a named timestamping authority signs your file's hash and the time. With blockchain anchoring, a public network records the hash in a block. Choose the authority when a rule or a counterparty asks for one. Choose a public network when you do not want the proof to rest on a single organization.
related: /glossary/trusted-timestamp, /compare/fileonchain-vs-opentimestamps, /guides/prove-a-file-existed-on-a-date, /glossary/settlement-receipt, /glossary/anchoring
updated: 2026-12-30
---

## Side by side

| | RFC 3161 timestamp | FileOnChain settlement receipt |
| --- | --- | --- |
| Who states the time | A Time Stamping Authority, described in the standard as a trusted third party | The block time of a public network |
| What you trust | The authority's clock, key, and policy | The network's consensus and the survival of its history |
| What you send | A hash, never the file | A hash or CID, never the file unless you opt in to storage |
| Is your identity included? | The authority must not include the requester's identity in the token | The wallet address that sent the transaction is public |
| Checking it later | Verify the token's signature and the authority's certificate | Read the transaction on the network |
| What can weaken it | A revoked or expired certificate, or an authority that closes | A network that stops, or history nobody keeps |
| Several at once | Request tokens from several authorities | Add receipts from several networks to one envelope |
| Standing | An internet standard since 2001, used in many signing tools | An open specification from one project |

The requirements on the authority are in [RFC 3161, section 2.1](https://www.rfc-editor.org/rfc/rfc3161#section-2.1).

## Choose RFC 3161 if

- A contract, a regulator, or a court procedure names it, or asks for a qualified timestamp.
- Your signing tool already requests one. PDF and code-signing tools often do.
- You want no public record of the event.

## Choose a public network if

- The two sides do not share an authority they both trust.
- You want the record to outlive any one company.
- You want anyone to be able to look it up without asking for a certificate chain.

## Use both

The two rely on different things, so together they cover each other. Request an RFC 3161 token for the file and anchor the same file on a network. FileOnChain has no built-in adapter for RFC 3161 tokens, so store the token beside the evidence file and check it with your timestamping tool.

## On legal weight

Neither a token nor a block is legal proof by itself, and rules vary by country. FileOnChain evidence shows integrity, signing keys, and timing. It makes no claim of legal validity. Ask a lawyer what your case needs.
