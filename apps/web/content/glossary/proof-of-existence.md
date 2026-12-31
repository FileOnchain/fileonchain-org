---
title: Proof of existence
seo: What Is Proof of Existence?
aliases: PoE
description: Proof of existence shows that a file existed by a certain time, without revealing it. How a public hash does this, what it needs, and what it cannot show.
answer: Proof of existence is evidence that a particular file existed no later than a certain moment. It is usually made by recording the file's hash somewhere public and dated, such as a blockchain transaction, while the file itself stays private.
related: /guides/prove-a-file-existed-on-a-date, /glossary/anchoring, /glossary/trusted-timestamp, /compare/fileonchain-vs-opentimestamps
updated: 2026-12-30
---

## What it is made of

1. **The exact file**, kept unchanged by whoever makes the claim.
2. **Its hash**, published in a place others can read.
3. **A date set by someone else**, such as the time of the block that holds the hash.

Leave one out and it stops working. A hash in your own database has no independent date. A public hash without the file has nothing to match.

## Why it only works in one direction

It gives the latest possible time, never the earliest. A photo from 2015 whose hash is recorded today has proof of existence from today. Nothing in the record says it is older, and nothing says it is new.

## Existence is not ownership

Anyone who holds a copy of a file can record its hash. Being first in the record shows that someone had the file by then. It does not show that they made it or have rights to it.

## Not to be confused with

- **Proof of work and proof of stake.** Those are ways for a network to agree on blocks.
- **Proof of storage.** That shows a provider still holds some data. Proof of existence says nothing about where the file is now.
