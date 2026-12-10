---
title: A schema miss is one line
description: Paste a document that fails validation and the report is one schema line. The field list exists on validateEnvelope. The page and the CLI leave it off.
date: 2026-12-10
author: Marc-Aurèle Besner
tags: protocol, verifier
---

`not a fileonchain-evidence envelope (nor a legacy-evidence-v1 package)` is the whole report. The function is `verifyEvidenceJson` in `@fileonchain/verify`. [/verify](/verify) runs it, `fileonchain verify` runs it, and the MCP tool `verify_evidence` runs it. A document that fails `validateEnvelope` comes back as that one sentence.

The list of fields is real. `validateEnvelope` in `@fileonchain/protocol` returns it. `verifyEnvelope`, given the object, joins that list into one `schema` line and returns before any later check. `buildEnvelope` throws the same list. The text tools reach `parseEnvelope` only after the JSON and wire-form stops. `parseEnvelope` returns null when the list is non-empty, so the sentence replaces it.

![A schema card with a red fail pill. Caption: One line, and the report stops.](/blog/images/schema-one-line.jpg)

## Three stops, before a field list

`verifyEvidenceJson` walks the text in order. Each stop below is one check, no `summary`, status **invalid**, `ok` false, and `attested` false. `ok` means nothing failed. `attested` means an artifact signature or an envelope signature verified. The four statuses are in [What an evidence envelope proves](/blog/what-an-evidence-envelope-proves).

1. `JSON.parse` throws. The check is named `schema`, the group is `schema`, and the detail is `not valid JSON`.
2. `scanWireJson` finds a problem. The check is named `wire-form`, the group is still `schema`, and the detail starts with `unsafe JSON wire form: `. The problems are joined with `; `. [A digest sees canonical JSON](/blog/a-digest-sees-canonical-json) is that scan.
3. `parseEnvelope` returns null. The check is named `schema` again, and the detail is the sentence at the top of this post.

A legacy-shaped document leaves the walk between the second stop and the third. The shape is `p` equal to `fileonchain-evidence`, `v` equal to the number `1`, and an `artifact` object. [A legacy package verifies as itself](/blog/a-legacy-package-verifies-as-itself) is that path, including the one-liner an invalid legacy package gets. A clean wire form is required before that branch runs. A duplicate key is the wire-form stop, and the legacy message is never reached.

When `parseEnvelope` returns the envelope, `verifyEnvelope` runs the rest of the report. Subject bytes and `--online` are forwarded only on that path. On any of the three stops they add no checks. The CLI still reads an `--artifact` file before it calls the function. A missing artifact file throws, and the process exits 2, with no report. A schema miss that does produce a report exits 1.

![A card listing JSON, wire-form, and schema, each with a red fail pill. Caption: Three stops, before a field list.](/blog/images/schema-three-stops.jpg)

## What the receipt shows

On [/verify](/verify) the receipt is stamped `INVALID`. The line under the title says `1 check`. The subject block is absent, the footer facts are absent, and the digest bars are absent, because those are copied from `summary` and this report has none. The one check sits in the section "Schema & claims". The other groups on the page read "No checks in this group for this envelope."

The command printed on the receipt omits `--artifact` and `--online`. Those flags are copied from `summary.inputs`. With no summary, the inputs are treated as offline and without subject bytes.

`fileonchain verify envelope.evidence.json --json` prints the same object. `fileonchain-verify` is that command. Without `--json`, the text run prints the check under `[schema]`, then:

```
result: INVALID
attested: no — no artifact or envelope signature verified cryptographically
```

There is no `summary` key in the JSON.

## The list is a return value

`validateEnvelope` returns an array of strings. An empty array means the structure passed. Cryptography, digests, and receipt contents are later steps. The strings come back in the order the function pushes them.

`null`, a number, and a string return one element:

```
not an object
```

An array is an object, so `[]` falls through. An empty object and an empty array both return:

```
protocol must be "fileonchain-evidence"
version must be 1
subject missing
signatures must be an array
receipts missing (use empty arrays)
```

`protocol` must be the string `fileonchain-evidence`. `version` must be the number `1`. The string `"1"` fails `version must be 1`.

A subject that is missing fails `subject missing`. A type outside the six labels fails with this string, which is long enough to put on its own line:

```
subject.type must be one of artifact|manifest|collection|event|resource|abstract
```

With no string digest and no `uri`, the error is `subject needs at least one digest or a uri`. A `sha256` that is a string must match 64 lowercase hex characters, or the error is `subject.digests.sha256 is not 64 lowercase hex chars`. Uppercase fails. A `0x` prefix fails. A `sha256` that is a number does not count as a digest. Another algorithm name, when its value is a string, is enough to satisfy "at least one digest", and this step does not format-check it. What the subject line says after a pass is in [A subject type does not change the hash](/blog/a-subject-type-does-not-change-the-hash).

`claims`, when present, must be an object that is not an array. Otherwise: `claims must be an object of namespaced entries`. Each key must be reverse-DNS, or the error names the key:

```
claims namespace "notNamespaced" is not reverse-DNS (e.g. org.example.thing)
```

The value under a well-formed key is not walked. [A signed claim is still an assertion](/blog/a-signed-claim-is-still-an-assertion) is what happens to that namespace on a full report.

`signatures` must be an array. An empty array passes. For each element, a missing or empty `signer.publicKey` is `signatures[i].signer.publicKey missing`. When a `signer` object is present and `scheme` is neither `eip191` nor `ed25519`, the error is `signatures[i].signer.scheme unknown`. A missing `signer` does not add the scheme line. `payloadDigest` must be 64 lowercase hex characters. The message says `signatures[i].payloadDigest is not 64 hex chars`. The test is the same lowercase pattern as subject `sha256`, so uppercase fails here too. `signature` must be a non-empty string, or the error is `signatures[i].signature missing`.

`receipts` missing, or `null`, is one error: `receipts missing (use empty arrays)`. An array in that position is an object, so the message is the three that follow, one per kind: `receipts.storage must be an array`, then settlement, then inclusion. Each receipt must have `type` equal to its array's kind (`receipts.storage[0].type must be "storage"`). `adapter` must look like `name/v1`, or the error is `receipts.<kind>[i].adapter must look like "name/v1"`. A well-formed id that this verifier has never registered is a later unknown, and that path is [An unknown adapter is not a failure](/blog/an-unknown-adapter-is-not-a-failure). `payload` must be an object and not `null`. An array is an object, so an array payload passes this step. A settlement receipt must have `system` as a string. The empty string is a string, so it passes. Storage and inclusion do not require `system`.

`createdAt` is checked only when the key is present. The pattern requires a date, a `T`, hours, minutes, seconds, and `Z` or a numeric offset. Fractional seconds are optional.

```
^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$
```

`2026-12-10T07:04:04Z` passes. `2026-12-10T07:04:04.144Z` passes. `2026-12-10T07:04:04+00:00` passes. `2026-12-10` fails. `2026-12-10T07:04Z` fails, because the seconds are missing. `null` and `""` fail. The error is `createdAt must be an ISO 8601 timestamp`. Leaving the key out passes.

An `envelope` member, when present, needs `digest.sha256` as 64 lowercase hex and `signatures` as an array. The digest message is `envelope.digest.sha256 is not 64 hex chars`. A missing digest fails that test, because the value read is `""`. Omitting the `envelope` member entirely is a draft, and this step accepts it.

![A card listing protocol and version, each with a red fail pill. Caption: The list is a return value.](/blog/images/schema-the-list.jpg)

## Joined, then the walk stops

Hand the object to `verifyEnvelope` and a non-empty list becomes one check. The name is `schema`, the group is `schema`, the status is **fail**, and the detail is the strings joined with `; ` — a semicolon, then a space. One error is that string alone. The function then returns. Subject integrity, the profile, the signatures, the digest, and the receipts do not run. `summarize` is called with the incomplete flag still false, and with no summary. A **fail** makes the report **invalid**.

`buildEnvelope` validates after it has filled in any receipt array the caller left out. Omitting `receipts` there does not produce `receipts missing (use empty arrays)`. A failure throws, and no envelope is returned:

```
Invalid evidence envelope: subject.type must be one of artifact|manifest|collection|event|resource|abstract; subject needs at least one digest or a uri
```

Callers that already hold an object use `verifyEnvelope`. The hosted page for a stored envelope does, and so does the seal-release action. A schema failure on that path is the joined list, and the walk stops. The page, the CLI, and `verify_evidence` hold text, so they take the one-sentence path instead.

![A card titled Object with schema marked fail. Caption: Joined, then the walk stops.](/blog/images/schema-joined-stops.jpg)

## A draft still passes this step

A draft is an envelope with no `envelope` member. `validateEnvelope` accepts it. The missing digest is a later warning, the incomplete flag is set there, and the report is **incomplete** when nothing else has failed. [A signed digest binds the receipts](/blog/a-signed-digest-binds-the-receipts) is that later line.

These also pass the schema step. A full report may still warn, or mark a check unknown, or fail a signature. This function does not read them.

- `signer.kind`, including a value outside `wallet`, `organization`, `agent`, `human`, and `service`.
- `purpose`, `scope`, and `signedAt`. `signedAt` is not compared to the timestamp pattern. `yesterday` passes.
- `signer.id`, `onBehalfOf`, and `keyStatusUrl`.
- `subject.name`, `mediaType`, `cid`, and `size`, whatever their types.
- `profile`, any string. On a later pass the schema line interpolates it: `evidence envelope v1 · profile <id>`.
- `id`, including a number.
- `extensions`, including keys that are not reverse-DNS.
- A claim value of any type, under a key that already matched.
- A digest algorithm other than `sha256`, when the value is a string.
- A settlement `system` of `""`.
- A `payload` that is an array.

Empty `signatures`, and empty `storage`, `settlement`, and `inclusion` arrays, pass. Unknown claim namespaces that match the key pattern pass. Adapter ids that match `name/v1` pass, registered or not.

![A schema card with a green pass pill. Caption: A draft still passes this step.](/blog/images/schema-draft-passes.jpg)

## Check one on your own machine

[/verify](/verify) takes the document and asks for no account and no wallet. The same function is the CLI:

```sh
fileonchain verify envelope.evidence.json --json
```

On a document that fails validation, `checks` has one element. `name` is `schema`, `status` is `fail`, and `detail` is the sentence at the top. `status` on the report is `invalid`. There is no `summary`.

To read the field list, call `validateEnvelope` on the parsed value. `buildEnvelope` throws that list, prefixed with `Invalid evidence envelope: `, and returns no envelope. `verifyEnvelope` on the same object prints the list in the `schema` detail and stops.

A document that passes this step continues. The schema line is then a **pass**, and the detail is `evidence envelope v1`, with ` · profile <id>` when the envelope sets a profile.
