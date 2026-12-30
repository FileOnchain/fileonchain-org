---
title: SHA-256 digest
seo: What Is a SHA-256 Digest?
aliases: SHA-256 hash, file hash, checksum
description: A SHA-256 digest is a 64-character fingerprint of a file's exact bytes. What it shows, what changes it, and how it differs from a CID or a signature.
answer: A SHA-256 digest is a 64-character fingerprint of a file's exact bytes. The same bytes always give the same digest, and changing a single byte gives a completely different one. You cannot rebuild the file from it.
related: /tools/file-hash, /glossary/cid, /guides/prove-a-file-existed-on-a-date, /glossary/canonical-json
updated: 2026-12-30
---

## See it for yourself

| Input | SHA-256 |
| --- | --- |
| `hello` | `2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824` |
| `Hello` | `185f8db32271fe25f561a6fc938b2e264306ec304eda518007d1764826381969` |

One capital letter, and nothing in common. Try your own file in the [file hash checker](/tools/file-hash).

## What changes a digest without you noticing

- Opening and saving a document, because many editors update hidden metadata
- Uploading a photo to a service that recompresses it
- Converting line endings when text moves between Windows and other systems

If a checksum fails and you do not know why, work through [the usual causes](/guides/why-a-sha-256-checksum-does-not-match).

Renaming a file does not change its digest. The name is not part of the bytes.

## Digest, CID, or signature?

- A digest identifies the bytes.
- A [CID](/glossary/cid) also identifies content, and records how it was hashed and structured. The two strings do not match.
- A signature shows that a key approved something. A digest alone names nobody.

## In an evidence envelope

The digest sits in `subject.digests.sha256`. Every verifier has to support SHA-256, for which nobody has published a [collision](/glossary/hash-collision). Other algorithms may appear next to it.
