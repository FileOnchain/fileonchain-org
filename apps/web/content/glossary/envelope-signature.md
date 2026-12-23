---
title: Envelope signature
seo: What Is an Envelope Signature?
description: An envelope signature shows which key assembled a finished evidence envelope. It covers every receipt, claim, and earlier signature through the digest.
answer: An envelope signature shows which key put together the finished evidence envelope. It signs the envelope digest, so it covers every claim, receipt, and artifact signature inside. Without one, anyone who edits the file can recompute the digest.
related: /glossary/artifact-signature, /glossary/envelope-digest, /blog/a-signed-digest-binds-the-receipts, /guides/read-a-verification-report
updated: 2026-12-23
---

## Why it matters

A digest alone detects accidents. If someone removes a receipt and recomputes the digest, the numbers agree again. A signature over the digest stops that, because the editor does not have the key.

This is why the verifier gives an unsigned but matching digest a `warning` and not a pass.

## More than one is fine

Envelope signatures sit outside the part of the document that is hashed. A second party can add theirs without breaking the first. Changing anything else, including the order of receipts, breaks them all.

## Not to be confused with

An [artifact signature](/glossary/artifact-signature) says who signed the subject. For a software release, the maintainer might make the artifact signature and the build system the envelope signature.
