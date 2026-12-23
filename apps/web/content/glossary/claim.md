---
title: Claim
seo: What Is a Signed Claim?
aliases: signed claim, attestation
description: A claim is a statement about a file inside an evidence envelope, such as a version or an approval. A signature shows who made it, not that it is true.
answer: A claim is a statement about the subject of an evidence envelope, such as its version, its license, or who approved it. When it is signed, you know which key made the statement. You do not know that the statement is true.
related: /blog/a-signed-claim-is-still-an-assertion, /glossary/application-profile, /glossary/artifact-signature, /compare/fileonchain-vs-ai-observability
updated: 2026-12-23
---

## What claims look like

Each group sits under a name based on a domain, written in reverse, so two producers do not collide:

```json
{
  "org.example.release": {
    "version": "2.4.0",
    "commit": "9f1c2ab",
    "builder": "ci"
  }
}
```

## Who checks the contents

A [profile](/glossary/application-profile) can define rules for its own group. The verifier marks every other group `unknown`: preserved, not judged. That is not an error.

## A useful habit

Read a report as "this key says that…". It keeps the signature, which is checked, apart from the statement, which is not.
