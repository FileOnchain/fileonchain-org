---
title: Artifact signature
seo: What Is an Artifact Signature?
description: An artifact signature shows which key signed the subject and its claims in an evidence envelope. It does not cover receipts added afterwards.
answer: An artifact signature shows which key signed the subject of an evidence envelope together with the claims about it. It answers the question "who signed or approved this?" and leaves out the receipts, which are added afterwards.
related: /glossary/envelope-signature, /blog/a-signature-cannot-change-its-context, /glossary/claim, /guides/read-a-verification-report
updated: 2026-12-23
---

## What the key signs

The signature covers the [canonical JSON](/glossary/canonical-json) of the protocol name and version, the purpose, the profile, the subject, the claims, and an optional scope. Because all of that is inside, a signature made for one purpose cannot be moved to another. The verifier compares a digest of that text first and fails the signature before running any cryptography if the context differs.

## Artifact signature or envelope signature?

| | Artifact signature | [Envelope signature](/glossary/envelope-signature) |
| --- | --- | --- |
| Covers | The subject and its claims | The finished document, receipts included |
| Typical signer | The author, an approver, or an agent | The build system or service that put the evidence together |
| Made | Before receipts exist | Last |

The verifier lists them on separate lines and never merges them into one result.

## What it does not show

It shows that a key signed. It does not show who holds the key, or that the claims are true. If a signer states a name or an address, the verifier reports that identity as `unknown`.
