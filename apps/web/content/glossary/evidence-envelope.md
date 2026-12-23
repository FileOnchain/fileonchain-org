---
title: Evidence envelope
seo: What Is an Evidence Envelope?
aliases: evidence package
description: An evidence envelope is a JSON file that ties a file's hash to signed claims, signatures, and receipts, so anyone can verify it on their own machine.
answer: An evidence envelope is a JSON document that ties one subject, such as a file, to claims about it, signatures over it, and receipts from outside systems. Anyone can verify it on their own machine without contacting whoever made it.
related: /guides/verify-an-evidence-package-offline, /blog/what-an-evidence-envelope-proves, /glossary/envelope-digest, /protocol
updated: 2026-12-23
---

## The four questions it answers

| Part | Question |
| --- | --- |
| `subject` | What is this evidence about? |
| `claims` | What does the producer say about it? |
| `signatures` | Which keys stand behind it? |
| `receipts` | What did storage, settlement, and inclusion systems record? |

## The smallest useful example

```json
{
  "protocol": "fileonchain-evidence",
  "version": 1,
  "subject": {
    "type": "artifact",
    "digests": { "sha256": "cf3315e196480491a6eb663f80effcca46536d8c9a9a181ff49d900a4253e3de" },
    "size": 41,
    "name": "run-42.txt"
  },
  "signatures": [],
  "receipts": { "storage": [], "settlement": [], "inclusion": [] }
}
```

This is a draft. It has no signatures and no digest over the document yet, so the verifier calls it `incomplete`. Finalizing it adds an [envelope digest](/glossary/envelope-digest).

## Envelope or package?

They are the same thing. "Evidence envelope" is the term in the [specification](/protocol). "Evidence package" is the everyday name used on buttons and pages. The suggested file name ends in `.evidence.json`.

## Not to be confused with

- **The file itself.** The envelope holds the file's hash, not its bytes.
- **A certificate.** Nobody issues it or approves it. It is checked by computation.
