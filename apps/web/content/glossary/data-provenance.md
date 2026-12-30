---
title: Data provenance
seo: What Is Data Provenance?
aliases: provenance, data lineage
description: Data provenance is the record of where data came from and what happened to it. What to capture, and which parts can be checked instead of believed.
answer: Data provenance is the record of where a piece of data came from, who handled it, and what was done to it. Good provenance lets someone else trace a file or a result back to its sources.
related: /glossary/claim, /agent-evidence, /compare/fileonchain-vs-c2pa, /compare/fileonchain-vs-github-artifact-attestations
updated: 2026-12-30
---

## What a useful record holds

- the hash of each input and of the output
- the program or model that was used, with its version
- who or what ran it, and who approved it
- when it happened
- a link to the earlier step, if there was one

## What can be checked, and what is only stated

| Part of the record | Can a stranger check it? |
| --- | --- |
| The output matches its hash | Yes, with the file |
| An input is the one named | Yes, with the input |
| A certain key signed the record | Yes |
| The record existed by a date | Yes, if it was timestamped outside |
| The output really came from those inputs | Only by running the step again, if it gives the same result each time |
| The named person did the work | No. It is a [claim](/glossary/claim) by the signer |

A record that mixes the two without saying so is easy to overrate. Keep them apart.

## Tools for different fields

[C2PA](/compare/fileonchain-vs-c2pa) embeds provenance in photos, video, and documents. [GitHub attestations](/compare/fileonchain-vs-github-artifact-attestations) cover software builds. An [evidence envelope](/glossary/evidence-envelope) is general: its claims can describe any step, under a namespace that says whose vocabulary it is.
