---
title: How to read a verification report
seo: Read a Verification Report, Line by Line
description: What valid, valid-with-warnings, incomplete, and invalid mean, what each check in a FileOnChain report tells you, and what to do about each result.
answer: Read the overall status first, then every line that is not a pass. A single failed check makes the report invalid. Warnings and unknowns do not mean something is broken: they mark what the evidence does not settle, such as a missing signature or a transaction nobody has looked up yet.
updated: 2026-12-23
related: /guides/verify-an-evidence-package-offline, /glossary/envelope-signature, /blog/an-unknown-adapter-is-not-a-failure, /verify
---

## The four results

| Status | Meaning | What to do |
| --- | --- | --- |
| `valid` | Every check passed | Read what was checked. It still says nothing about truth |
| `valid-with-warnings` | Nothing failed, and at least one line is a warning or unknown | Read those lines and decide whether they matter to you |
| `incomplete` | Nothing failed, but an essential part is missing, such as the envelope digest | Ask the sender for the finalized file |
| `invalid` | At least one check failed | Do not rely on it. Find the failed line below |

Expect `valid-with-warnings` almost every time. An unsigned envelope always lands there. So does a signed one, because the verifier cannot confirm on its own that a key was not revoked, and it says so instead of guessing.

The report also says `attested: yes` or `attested: no`. That is a separate question: whether at least one signature verified. An unsigned envelope can be well formed and still have nobody behind it.

## When a line fails

| Check | Why it fails | What to try |
| --- | --- | --- |
| `schema` | The JSON is not a well-formed envelope, or a required field is missing | Confirm you have the evidence file and not another JSON file. Ask for it again if it was copied by hand |
| `subject-sha256` | The file you supplied is not the file that was sealed | Get the original. Re-saving, converting, or recompressing changes the bytes |
| `subject-size` | The file has a different length from the one sealed | Same cause as above, often a truncated download |
| `signature[n]` | The signature does not match, or it was made for another subject, claim set, purpose, or scope | Treat that signature as absent and ask the signer |
| `envelope-digest` | Something in the envelope changed after it was finalized | Ask for an untouched copy. An edited receipt or claim is enough to cause this |
| `envelope-signature[n]` | The assembler signed a different version of the envelope | Ask for the version they signed |
| `profile` | The claims do not meet the profile's rules, such as a missing run id | The producer has to fix and reseal |

## When a line is a warning or unknown

| Line | What it is telling you |
| --- | --- |
| `artifact-signatures` warning | Nobody signed the subject. You have integrity and time, with no attribution |
| `envelope-digest` warning | The digest matches, but no valid envelope signature covers it. Anyone who edits the file can recompute it |
| `envelope-signatures` unknown | Nobody vouches for the assembled document as a whole |
| `signature[n]:identity` unknown | The signer states an identity. The signature proves the key, not that identity |
| `signature[n]:delegation` warning | The signer says it acts for someone else and offers no proof |
| `signature[n]:key-status` unknown | Whether the key was revoked. The verifier never settles this itself. If the signer named an address to check, the line shows it |
| `settlement[n]` unknown | The transaction has not been confirmed. Go online or open the explorer link |
| `inclusion[n]` unknown | The [Merkle proof](/glossary/merkle-root) is consistent, but no confirmed transaction carries its root |
| `claims:<namespace>` unknown | This verifier has no rules for that claim set. It is preserved and unchecked |

A `skipped` line means you did not ask for that check, for example because you left out the original file.

## A quick reading order

1. Any `fail`? Stop there.
2. Did `subject-sha256` pass, or was it skipped? If it was skipped, the report says nothing about your copy of the file.
3. Who signed? Look at artifact signatures and envelope signatures separately. The first group signed the subject and its claims. The second assembled the document.
4. Which system recorded it, and did anyone confirm the transaction?
5. Now read the claims, as statements by the signers you just identified.
