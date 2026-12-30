---
title: Canonical JSON
seo: What Is Canonical JSON?
description: Canonical JSON is one fixed way to write a JSON document, with sorted keys and no spaces, so every program computes the same hash. Rules and examples.
answer: Canonical JSON is one fixed way of writing a JSON value, so that every program produces the same bytes and therefore the same hash. In the Evidence Protocol that means sorted keys, no extra spaces, and UTF-8.
related: /blog/a-digest-sees-canonical-json, /glossary/envelope-digest, /glossary/sha-256-digest, /protocol
updated: 2026-12-30
---

## The problem it solves

These two documents mean the same thing and hash to different values:

```json
{ "size": 41, "name": "run-42.txt" }
```

```json
{"name":"run-42.txt","size":41}
```

The second one is the canonical form. The [JSON canonicalizer](/tools/json-canonicalizer) makes it from any document. Hashing and signing always use it, so you can indent the file for reading without breaking a signature.

## The rules that catch people out

- Keys are sorted by UTF-16 code unit, the default string order in JavaScript. Other languages often sort differently for rare characters.
- Array order is kept, because it carries meaning.
- Text is not normalized. An accented letter stored in two different ways gives two different hashes.
- Duplicate keys are rejected in the raw text, before parsing.
- Whole numbers are safest. Write anything unusual as a string.

## Is it the same as RFC 8785?

The goal is the same as the JSON Canonicalization Scheme in [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785), and the key order and number format are close. The [protocol specification](/protocol) defines its own rules and adds refusals, such as negative zero. Follow the specification when you write an implementation, and test it against the published fixtures.
