---
title: Tamper-evident
seo: What Does Tamper-Evident Mean?
aliases: tamper evidence
description: Tamper-evident means a change can be detected, not that it is prevented. How it differs from tamper-proof, and what a tamper-evident record needs.
answer: Tamper-evident means that a change to something can be detected afterwards. It does not mean that the change is prevented. A sealed jar can still be opened, but you can see that it was.
related: /glossary/sha-256-digest, /agent-evidence, /guides/check-a-backup-is-complete-and-unchanged, /glossary/envelope-digest
updated: 2026-12-30
---

## Tamper-evident, tamper-resistant, tamper-proof

| Term | Promise |
| --- | --- |
| Tamper-evident | You can tell that it was changed |
| Tamper-resistant | It is hard to change |
| Tamper-proof | It cannot be changed. Rarely true, so be careful with the word |

NIST describes [tamper evident](https://csrc.nist.gov/glossary/term/tamper_evident) as a process that makes alterations to data easily detectable.

## What a tamper-evident record needs

A hash on its own is not enough. Someone who edits a log can compute a new hash for the edited version. The reference value has to be out of their reach:

- **signed**, with a key the editor does not have, or
- **recorded elsewhere**, for example in a public transaction made before the edit.

## Detecting is not restoring

If a check fails, you know that the file is not the original. You do not know what changed, and you cannot get the original back from its hash. Keep more than one copy.

## Deletion is a separate problem

A missing file has no hash to compare. To notice that entries were removed, you need a list of what should be there, such as a manifest or a count, that is itself protected.
