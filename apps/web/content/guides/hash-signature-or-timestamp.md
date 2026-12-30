---
title: Hash, signature, or timestamp: which one do you need?
seo: Hash vs Digital Signature vs Timestamp
description: A hash shows a file is unchanged, a signature shows which key approved it, and a timestamp shows it existed by a date. Pick the right one, or combine them.
answer: Use a hash to show that a file has not changed, a digital signature to show which key approved it, and a timestamp to show that it existed by a certain date. None of them does the job of another. If someone may later question all three points, combine them.
updated: 2026-12-30
related: /guides/prove-a-file-existed-on-a-date, /glossary/artifact-signature, /glossary/settlement-receipt, /glossary/evidence-envelope
---

## Compare them

| | Hash | Digital signature | Timestamp |
| --- | --- | --- | --- |
| Question it answers | Are these the same bytes? | Which key approved these bytes? | Did these bytes exist by then? |
| What you need to make one | The file | The file and a private key | The file's hash and an outside party |
| What the other side needs | The file and a hash they trust | The file, the signature, and your public key | The file and the public record or token |
| Shows a date | No | No. The signer can write any date | Yes, the latest possible one |
| Names someone | No | A key, not a person | No |
| Main weakness | Anyone can make a new hash for a changed file | A stolen key signs just as well | Cannot be added for a past date |

## Pick by situation

- **Someone downloads a file from you.** Publish a [hash](/glossary/sha-256-digest), on a different site from the download if you can. Add a signature if people should be able to detect a swapped file even when the site is compromised.
- **You approve a document or a release.** Sign it. The reader needs to get your public key from somewhere they already trust.
- **You may need to show you had something first.** Get a [timestamp](/guides/prove-a-file-existed-on-a-date) now. It cannot be done later.
- **You keep records that others may question.** Use all three, and keep the original files.

## Two common mix-ups

**"It is signed, so the date is proven."** A signature covers whatever the signer wrote, including a wrong date. Only a record made by someone else, such as a timestamping authority or a public network, limits when it could have been made.

**"The hash matches, so it is authentic."** The hash matches whatever you compared it with. If the attacker supplied both the file and the hash, they match perfectly. The hash has to come from a place you trust.

## Order matters

Sign first, then timestamp the file together with its signature. That shows the signature itself existed by that date, which helps if the key is lost or stolen later: signatures made before the date can be told apart from ones made after.

## All three in one file

An [evidence envelope](/glossary/evidence-envelope) is a JSON file with a place for each: the hash of the subject, the signatures, and the receipts from outside systems. The [open verifier](/verify) reports each part on its own line, so a good hash never hides a missing signature.

## What none of them shows

That the contents are true, that a person rather than a key was behind it, or that a court will accept it. If the result matters legally, ask a lawyer which form your case needs.
