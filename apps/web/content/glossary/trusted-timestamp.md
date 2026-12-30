---
title: Trusted timestamp
seo: What Is a Trusted Timestamp?
aliases: trusted timestamping, digital timestamp
description: A trusted timestamp is a date for a file's hash that comes from someone other than the file's owner. The kinds, how each is checked, and when they fail.
answer: A trusted timestamp is a statement of when a file's hash was seen, made by a party that the file's owner does not control. That party can be a timestamping authority that signs the time, or a public network whose blocks carry one.
related: /compare/fileonchain-vs-rfc-3161-timestamping, /glossary/proof-of-existence, /guides/prove-a-file-existed-on-a-date, /compare/fileonchain-vs-opentimestamps
updated: 2026-12-30
---

## Why your own clock does not count

You can set your computer's date to anything. File dates, document properties, and log files on your own servers can all be edited afterwards. They may be correct, but they give the other side no reason to believe you.

## Two ways to get one

| | Authority | Public network |
| --- | --- | --- |
| Who states the time | A timestamping service signs it | The block that includes the hash |
| Standard | [RFC 3161](https://www.rfc-editor.org/rfc/rfc3161) | None shared by all networks |
| What you keep | The signed token | The transaction's identifier |
| You rely on | One organization and its key | The network and its history |

NIST uses the term in the narrow sense. Its [glossary](https://csrc.nist.gov/glossary/term/trusted_timestamp) defines a trusted timestamp as one signed by a Trusted Timestamp Authority. A block time is not that, so check which one a rule or a contract means.

## How exact it is

A block time is set by whoever produces the block, within limits the network enforces. Treat it as accurate to minutes, not seconds. It is good for "by that day" and not for deciding which of two events came first in the same minute.

## In an evidence envelope

FileOnChain records block-based times as [settlement receipts](/glossary/settlement-receipt). It has no built-in adapter for RFC 3161 tokens, so keep a token as a separate file next to the envelope.
