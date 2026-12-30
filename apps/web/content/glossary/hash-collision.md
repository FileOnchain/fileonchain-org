---
title: Hash collision
seo: What Is a Hash Collision?
aliases: collision attack
description: A hash collision is two different files with the same hash. Why MD5 and SHA-1 are unsafe for evidence, why SHA-256 is still used, and what to do.
answer: A hash collision is two different inputs that give the same hash. Collisions must exist, because there are more possible files than hashes. A hash function is safe to rely on as long as nobody can find one.
related: /glossary/sha-256-digest, /tools/file-hash, /glossary/evidence-envelope, /guides/hash-signature-or-timestamp
updated: 2026-12-30
---

## Which hash functions are safe?

| Function | Collisions found? | Use for evidence? |
| --- | --- | --- |
| MD5 | Yes, and they are cheap to make | No |
| SHA-1 | Yes. Google and CWI Amsterdam [published two PDFs with the same SHA-1](https://security.googleblog.com/2017/02/announcing-first-sha1-collision.html) in 2017 | No |
| SHA-256 | None known publicly | Yes |

MD5 still catches accidental damage, such as a broken download. It cannot protect you from someone who wants two files to match.

## Collision or second preimage?

- **Collision:** the attacker makes both files, and gets one approved and swaps in the other.
- **Second preimage:** the attacker starts from your file and looks for another with the same hash. This is much harder, and is not practical even for MD5.

So a collision is a risk when you accept a file from someone else and record only its hash. It is not a way to forge a match for a file you made yourself.

## Planning for the long term

A function that is safe today may not be in 20 years. For records you must keep that long, store the original files, and make new evidence with a newer function before the old one breaks. The Evidence Protocol requires SHA-256 and lets other digests sit beside it in `subject.digests`.
