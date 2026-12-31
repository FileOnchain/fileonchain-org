---
title: The summary copies the document
description: The report summary copies subject, receipts, and signature counts from the document. A schema miss has no summary. The stored digest is copied as written.
date: 2026-12-31
author: Marc-Aurèle Besner
tags: protocol, verifier
---

A verification report has two parts. `checks` is the list of lines the verifier ran. `summary` is a compact copy of the document those lines were run against. The receipt on [/verify](/verify) prints the subject block, the receipt line items, and the footer from that copy. The copy is assembled so a renderer can show the report without opening the envelope again.

[What an evidence envelope proves](/blog/what-an-evidence-envelope-proves) is what a local check is allowed to mean. [A schema miss is one line](/blog/a-schema-miss-is-one-line) is the stop that leaves the summary off. This post is the copy itself: which fields are taken, which empty values are left out, and what the summary is not allowed to invent.

The conformance fixture `full-receipts-envelope-signed.json` already carries one. `fileonchain verify` with `--json` writes this summary for that file:

```json
{
  "format": "envelope",
  "protocol": "fileonchain-evidence",
  "version": 1,
  "subject": {
    "type": "artifact",
    "name": "run-42.txt",
    "sha256": "cf3315e196480491a6eb663f80effcca46536d8c9a9a181ff49d900a4253e3de",
    "mediaType": "text/plain",
    "size": 41
  },
  "artifactSignatures": 1,
  "envelopeSignatures": 1,
  "receipts": [
    {
      "name": "storage[0]:fileonchain-storage/v1",
      "type": "storage",
      "adapter": "fileonchain-storage/v1",
      "adapterKnown": true,
      "uri": "https://example.org/run-42.txt"
    },
    {
      "name": "settlement[1]:fileonchain-evm-anchor/v1",
      "type": "settlement",
      "adapter": "fileonchain-evm-anchor/v1",
      "adapterKnown": true,
      "system": "eip155:11155111",
      "txHash": "0xabababababababababababababababababababababababababababababababab",
      "blockNumber": 123456
    },
    {
      "name": "inclusion[2]:fileonchain-merkle/v1",
      "type": "inclusion",
      "adapter": "fileonchain-merkle/v1",
      "adapterKnown": true,
      "root": "c65931db4620129dc23859c0e27ca47120d287928649f0f86d37c42965c61302"
    }
  ],
  "inputs": {
    "subjectBytes": false,
    "online": false
  },
  "createdAt": "2026-07-11T12:00:00Z",
  "envelopeDigest": "19d6b2c22232c9815903a9152d48773346d8c49646fda7b7b0d286f35e3a91a8"
}
```

![A card titled Report summary listing format envelope, subject run-42.txt, artifact signatures 1, and envelope signatures 1. Caption: Copied from the document.](/blog/images/summary-copied-fields.jpg)

The human CLI printout lists the checks and the overall status. The summary is in the JSON. `summarizeEnvelope` in `@fileonchain/verify` builds it after the checks have run. Every value on that object is copied from the envelope, or from the flags the caller passed. The one judgement is whether an adapter or a profile is registered with this verifier.

## The subject is copied field by field

`format` is `"envelope"` on this path. `protocol` and `version` are copied from the document. On a schema-valid envelope those two values are `fileonchain-evidence` and `1`, because validation already required them.

The subject copy always includes `type`. The other fields are included when they are present:

- `name`, `cid`, `uri`, and `mediaType` are copied when the value is truthy. An empty string is left out. The fixture above has a name and a media type, and no CID or URI, so those two keys are absent.
- `sha256` is copied from `subject.digests.sha256` when that value is truthy. Another algorithm sitting beside it is left out. The summary has one digest field.
- `size` is copied whenever the key is present, including `0`. A missing size is left out.

The schema check does not read `name`, `cid`, `uri`, `mediaType`, or `size`. [A subject type does not change the hash](/blog/a-subject-type-does-not-change-the-hash) is that subject line. The summary copies whatever is there. A size of `0` appears as `0`. An empty name does not appear at all.

`id` is copied when it is truthy. `""` is left out. A single space is copied. `createdAt` is copied when it is truthy. The report type describes that string as a producer-asserted time, claimed and not proven. [A settlement receipt names a transaction](/blog/a-settlement-receipt-names-a-transaction) is the other clock.

## Signature counts are lengths

`artifactSignatures` is the length of the artifact signature array. `envelopeSignatures` is the length of `envelope.signatures`, or `0` when the envelope member is absent. The counts do not ask whether those signatures verified.

`signed-artifact.json` has one artifact signature and an empty envelope-signature array. The summary records `1` and `0`. The report is `attested`, because that artifact signature verified. `minimal-hash-only.json` records `0` and `0`, and `attested` is false. A failed signature still counts: `invalid-signature.json` records the signatures that are on the document.

The two counts stay apart on purpose. Who signed the subject is a different fact from who assembled the envelope. The footer on the receipt prints both numbers.

## Receipts follow the flat walk

Receipts are copied as one list: storage, then settlement, then inclusion. The index in `name` is that flat position, the same number the check lines use. [An unknown adapter is not a failure](/blog/an-unknown-adapter-is-not-a-failure) is that numbering. On the full-receipts fixture, one of each is `storage[0]`, `settlement[1]`, and `inclusion[2]`. A second storage receipt becomes `storage[1]`, and the settlement line moves to `settlement[2]`.

Each line copies `type` and `adapter`. `adapterKnown` is true when `getAdapter` finds that id. An unregistered id such as `acme-notary/v1` is still copied, with `adapterKnown` false. The receipt stays on the summary. The check line for it is unknown.

Payload fields are copied only when they have the type the reference adapters define, and only when a string is non-empty:

- `system` is the receipt's own `system` when that string is non-empty. Otherwise a non-empty `payload.chainId` is copied into `system`. On the fixture, `system` is `eip155:11155111`, so that value is kept even though `payload.chainId` is `evm:11155111`. An empty `system` with `payload.chainId` set to `evm:11155111` copies `evm:11155111`.
- `txHash`, `timestamp`, `uri`, and `root` are copied when they are non-empty strings. An empty string is left out. A numeric `txHash` is left out.
- `blockNumber` is copied when it is a finite number. `123456` is copied. `123456.5` is copied. `-1` is copied. The string `"123"`, `NaN`, and `Infinity` are left out.

Nothing on the line is derived. The summary does not look up a chain name, does not shorten a hash, and does not fill a missing URI from the subject.

![Three stacked receipt rows labeled storage 0, settlement 1, and inclusion 2. Caption: Storage, then settlement, then inclusion.](/blog/images/summary-flat-receipts.jpg)

## The stored digest is copied as written

When the envelope member is present, `envelopeDigest` is `envelope.digest.sha256` as stored. The summary does not recompute it. On `tampered-receipt.json` the digest check fails, because a receipt changed after finalization. The summary still carries the stored digest:

```
19d6b2c22232c9815903a9152d48773346d8c49646fda7b7b0d286f35e3a91a8
```

The fail line names the digest the verifier computed and the digest the envelope says. The summary keeps the stored value, so a renderer can still print the digest the file claims. A draft has no envelope member. The summary then has no `envelopeDigest`, and `envelopeSignatures` is `0`. The receipt footer prints `none (draft)` for that missing digest.

When the envelope sets a `profile`, the summary copies the string and sets `profileKnown` from `getProfile`. `org.fileonchain.agent/v1` on `agent-profile-multi-signer.json` is known. `com.example.unknown/v9` on `unknown-profile.json` is copied with `profileKnown` false. An empty profile string is left out. With no profile key, both `profile` and `profileKnown` are absent.

## A schema miss has no summary

`summary` is optional on the report. It is absent when the document never became an envelope the verifier could walk.

- The text is not JSON. The check is `schema`, detail `not valid JSON`.
- `scanWireJson` finds a duplicate key or a `"__proto__"` key. The check is `wire-form`.
- The object fails `validateEnvelope`, or `parseEnvelope` returns null. The check is `schema`.
- A legacy-shaped document fails its own validation. The check is `schema`, detail `looks like legacy-evidence-v1 but fails its validation`.

Each of those reports has checks, a status of **invalid**, and no `summary` key. [/verify](/verify) then has no subject block, no footer facts, and no digest bars, because those are copied from the summary. The command printed on the receipt omits `--artifact` and `--online`, because `summary.inputs` is absent.

A report that is **invalid** for a later reason still has a summary. A digest mismatch, a failed signature, and a failed subject hash all keep the copy. The document was an envelope. The checks found a failure.

![Two cards. The left card is titled Schema miss with a red fail pill and the line No summary. The right card is titled Digest mismatch with a red fail pill and a stored digest. Caption: A schema miss has no summary.](/blog/images/summary-schema-none.jpg)

## Inputs record what was asked

`inputs` records two flags. `subjectBytes` is true when the caller supplied subject bytes, including an empty byte array. `online` is true when online receipt checks were requested. The flags describe the request. They do not describe the outcome.

On `minimal-hash-only.json` with no extra flags, both are false. Pass the fixture bytes and `subjectBytes` becomes true. Pass `--online` and `online` becomes true. The receipt uses those flags to print the CLI command that would reproduce the report. File names are the caller's. The summary does not store them.

![Two cards. The left card shows stored digest matching a pass pill. The right card shows stored digest beside a fail pill reading digest mismatch. Caption: The stored digest is copied.](/blog/images/summary-stored-digest.jpg)

## A legacy package is summarized as itself

[A legacy package verifies as itself](/blog/a-legacy-package-verifies-as-itself) is the older format. `summarizeLegacyPackage` writes `format` as `legacy-evidence-v1`. `protocol` and `version` come from the format constants, `fileonchain-evidence` and `1`. `sessionId`, when present, is copied to `id`. On `legacy-evidence-v1.json` that id is `session-42`.

The subject type is always `artifact`. `sha256` and `cid` are copied from the artifact. `size` is copied from `byteLength`. `createdAt` is copied. There is no envelope digest. `envelopeSignatures` is `0`.

Legacy receipts have no adapter id. The summary labels each one `legacy-evidence-v1` and sets `adapterKnown` true. The names match the legacy check lines: `storage[0]`, `settlement[0]`. Those indices restart inside each array. A settlement `system` is the package `chainId`, so the fixture copies `evm:11155111`. An evidence-only storage entry has no URI, and the line has no `uri`.

After `fileonchain migrate`, the same record is an envelope. The summary then uses the envelope path: adapter ids, flat indices, a stored digest, and `system` written as `eip155:11155111`.

## Check one on your own machine

[/verify](/verify) takes the envelope and asks for no account and no wallet. The same verifier is the CLI:

```sh
fileonchain verify full-receipts-envelope-signed.json --json
```

On that fixture, `summary.receipts` has three lines, `summary.envelopeDigest` is the stored digest, and `summary.inputs` is offline with no subject bytes. Pass a document that fails the schema and the JSON has no `summary`. Pass `tampered-receipt.json` and the summary is present, the stored digest is unchanged, and `status` is `invalid`.

![A laptop showing a receipt headed valid-with-warnings, with subject run-42.txt and three unknown receipt lines. Caption: Checked on this machine.](/blog/images/summary-local-check.jpg)

The [report guide](/guides/read-a-verification-report) is the reading order for the check lines. The [evidence envelope](/glossary/evidence-envelope) is the document the summary copies. The summary names that document. The check lines say what the check found.
