---
title: Hash-only evidence
seo: What Is Hash-Only Evidence?
aliases: evidence-only
description: Hash-only evidence publishes a file's fingerprint and keeps the file private. Why it is the default, what it reveals, and the one risk to plan for.
answer: Hash-only evidence records a file's fingerprint and keeps the file itself with you. Nobody can read the content from the hash, and you can show the original later to the people who need to see it. It is the default on FileOnChain.
related: /glossary/storage-receipt, /guides/prove-a-file-existed-on-a-date, /blog/the-bytes-can-stay-where-they-are, /upload-file
updated: 2026-12-23
---

## What others can see

The transaction shows a hash-based identifier, the time, and the address that sent it. The evidence file can also hold the file's name, type, and size, so check it before you publish it.

## When a hash is not private enough

If the content is one of a few likely values, someone can hash each guess and compare. A hash of "yes" or of a phone number is easy to test this way. For short or predictable content, put it in a file with a long random string and seal that file. Keep the string with the original.

## The risk to plan for

You hold the only copy. If you lose the original, the hash matches nothing and the evidence cannot be used. Back it up as carefully as the evidence file.

## When to store the bytes instead

When other people have to be able to fetch the file without you. See [how to store a file on a blockchain](/guides/store-a-file-on-chain).
