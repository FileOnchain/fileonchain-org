---
title: Multihash
seo: What Is a Multihash?
description: A multihash is a digest with two small numbers in front that say which hash function made it and how long it is. The format, with a decoded example.
answer: A multihash is a hash with a short label in front that says which hash function was used and how many bytes follow. Software can then read a digest without being told in advance what kind it is.
related: /glossary/cid, /tools/cid-decoder, /glossary/sha-256-digest, /glossary/content-addressing
updated: 2026-12-30
---

## The format

```text
<function code> <length in bytes> <digest>
```

The SHA-256 of `hello` as a multihash, in hexadecimal:

```text
12 20 2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
```

`12` means SHA-256 and `20` is 32 in hexadecimal, the number of bytes in the digest. Take those two bytes off and you have the ordinary SHA-256.

## Codes you will meet

| Code | Function |
| --- | --- |
| `0x12` | SHA-256, listed as `sha2-256` |
| `0x13` | SHA-512, listed as `sha2-512` |
| `0x16` | SHA3-256 |
| `0x1e` | BLAKE3 |

The full list is the [multicodec table](https://github.com/multiformats/multicodec/blob/master/table.csv).

## Why CIDs start the same way

A [CID](/glossary/cid) holds a version, a content type, and a multihash. For CIDs of one kind the first bytes never change, so neither do the first letters. This is why so many begin with `Qm` or `bafy`. The [CID decoder](/tools/cid-decoder) shows each part.

## In an evidence envelope

Envelopes do not use multihashes. Digests are stored by name, as in `"digests": { "sha256": "…" }`, so a person can read which function it was.
