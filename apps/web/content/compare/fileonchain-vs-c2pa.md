---
title: FileOnChain vs C2PA Content Credentials
seo: FileOnChain vs C2PA Content Credentials
description: C2PA embeds provenance inside photos, video, and documents. FileOnChain keeps evidence beside any file, with public receipts. How they differ and combine.
answer: Use C2PA for photos, video, audio, and documents that move through cameras, editors, and publishers, because the provenance travels inside the file. Use FileOnChain when the subject can be any bytes, when you cannot modify the file, or when you want a public network to record the time.
related: /glossary/evidence-envelope, /glossary/artifact-signature, /guides/prove-a-file-existed-on-a-date, /compare/fileonchain-vs-sigstore
updated: 2026-12-23
---

## Side by side

| | C2PA Content Credentials | FileOnChain |
| --- | --- | --- |
| Main use | Origin and edit history of digital media | Integrity, signers, and receipts for any artifact |
| Where the record lives | Usually embedded in the asset, or linked through a watermark or fingerprint | In a separate JSON file beside the artifact |
| Does sealing change the file? | Embedding writes the manifest into the file | No. The file is only hashed |
| Who is trusted to sign | Certificates from authorities on the C2PA Trust List | Any key. The verifier reports the key and leaves identity to you |
| Edit history | Built in, including the ingredients an asset was made from | Not modelled. Each version is a separate subject |
| Public timestamp | Not a blockchain record | Settlement receipts from public networks |
| If the record is stripped | Durable credentials can find it again through a watermark or fingerprint | The evidence file is separate, so you have to keep it |
| Display | Supporting apps can show a mark to viewers | A report page and a status badge |

C2PA details come from the [C2PA 2.2 explainer](https://spec.c2pa.org/specifications/specifications/2.2/explainer/Explainer.html) and [FAQ](https://c2pa.org/faqs/), read in December 2026.

## Choose C2PA if

- You publish images, video, or audio and want viewers to see where it came from.
- Your camera or editing software already writes Content Credentials.
- You need a chain of edits, with each step recorded.
- You want signers vetted through a conformance program.

## Choose FileOnChain if

- The subject is a dataset, a release archive, a log, a contract, or an agent's output.
- The file must stay byte-for-byte as it is.
- You want evidence that anyone can produce without a certificate.
- You want the time recorded by a network that neither party runs.

## Use both

Finish the media file first, Content Credentials included, and then seal it. The digest covers the embedded manifest, so the evidence file shows that this exact credentialed version existed by the block time. Seal last: embedding credentials afterwards changes the bytes and breaks the match.

## A shared limit

The C2PA explainer says its credentials make no value judgment about whether provenance data is true. The same goes here. Both formats show who signed a statement and that nobody changed it since.
