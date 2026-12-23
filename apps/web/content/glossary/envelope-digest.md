---
title: Envelope digest
seo: What Is an Envelope Digest?
description: The envelope digest is the SHA-256 of a finished evidence envelope, minus its own envelope block. It changes if any claim, receipt, or signature changes.
answer: The envelope digest is the SHA-256 hash of an evidence envelope's canonical JSON, with the block that stores the digest left out. Changing any claim, receipt, or artifact signature changes the digest.
related: /glossary/envelope-signature, /glossary/canonical-json, /blog/a-signed-digest-binds-the-receipts, /protocol
updated: 2026-12-23
---

## How it is computed

1. Take the envelope and remove its `envelope` member.
2. Encode the rest as [canonical JSON](/glossary/canonical-json).
3. Hash the bytes with SHA-256 and write the result as lowercase hex.

Leaving out the `envelope` member avoids a loop, since the digest cannot include itself. It also gives envelope signatures a place to collect without changing the value they sign.

## Envelope digest or subject digest?

The subject digest is the hash of the file. The envelope digest is the hash of the document about the file. Two envelopes for one file share the first and differ in the second.

## How the verifier reports it

| Result | Reason |
| --- | --- |
| `pass` | It matches, and a valid [envelope signature](/glossary/envelope-signature) covers it |
| `warning` | It matches but nothing signs it, or the envelope is still a draft |
| `fail` | It does not match, so the content changed after finalizing |
