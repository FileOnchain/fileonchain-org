---
title: A claimed identity stays unknown
description: After a matching payload digest, identity, delegation, and key status stay unknown or warned. A key-status URL is copied and not fetched.
date: 2026-12-24
author: Marc-Aurèle Besner
tags: protocol, verifier
---

An artifact signature answers which key signed the subject and the claims. The same signature object can also carry a name, a delegation, and a URL for key status. The reference verifier records those three fields after the payload digest matches. None of the three lines is a pass.

[A signature cannot change its context](/blog/a-signature-cannot-change-its-context) is the payload those signatures cover, and it names the three lines in brief. [What an evidence envelope proves](/blog/what-an-evidence-envelope-proves) is what a local check is allowed to mean. This post is the lines themselves: when they appear, what they print, and what the verifier leaves for the relying party.

The conformance fixture `agent-profile-multi-signer.json` already carries them. Signature 0 is a wallet with no `id`. Signature 1 is an agent key:

```json
{
  "kind": "agent",
  "id": "agent://reporter-1",
  "publicKey": "ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c",
  "scheme": "ed25519",
  "onBehalfOf": {
    "kind": "organization",
    "id": "example.org"
  }
}
```

On that fixture, `fileonchain verify` writes these four lines for the second signature. The scheme line passes. The three lines after it do not. The CLI prints key-status in its own group, so `signature[0]:key-status` appears between the two signatures.

```
signature[1]              pass     ed25519 signature by ea4a6c63…
signature[1]:identity     unknown  claims identity "agent://reporter-1" (agent) — the signature proves the key, not the identity binding
signature[1]:delegation   warning  claims to act for example.org with no verifiable delegation statement
signature[1]:key-status   unknown  no key-status endpoint declared — revocation cannot be checked from the envelope alone
```

![A card titled Artifact signature with four rows: signature pass, identity unknown, delegation warning, and key status unknown. Caption: Three lines after the signature.](/blog/images/identity-three-lines.jpg)

The first signature on the same fixture has no `id` and no `onBehalfOf`. It still gets a key-status line. Key status is written for every artifact signature whose payload digest matched. Identity is written when `signer.id` is truthy. Delegation is written when `signer.onBehalfOf` is truthy.

## The signer fields sit beside the signature

`artifactSigningPayload` in `@fileonchain/protocol` covers the protocol, the version, the purpose, the profile when one is set, the subject, the claims when there are any, and the scope when the signature carries one. The signer object is outside that string. Adding `id`, changing `kind`, attaching `onBehalfOf`, or setting `keyStatusUrl` leaves `payloadDigest` as it was. On `signed-artifact.json`, that digest is:

```
acfd62f12e1b42c73488f276a5f110cc7479b7a64be587696f22f395e313ddee
```

The scheme check still recovers the same wallet. The new fields change the report, and they change the envelope digest, because the digest covers the artifact signatures. A finalized envelope that gains an `id` has to be restamped. Until then the digest line fails with `content changed after finalization`, and the artifact signature can still pass.

![Two regions. The left card lists protocol, purpose, subject, and claims under Artifact signing payload. The right card lists signer id, onBehalfOf, and keyStatusUrl under Signature record. Caption: The name is stored. The payload does not cover it.](/blog/images/identity-outside-payload.jpg)

[A schema miss is one line](/blog/a-schema-miss-is-one-line) already records that `validateEnvelope` does not walk `kind`, `id`, `onBehalfOf`, or `keyStatusUrl`. A `kind` of `robot` passes. A missing `kind` passes. An `onBehalfOf` of `{}` passes. A numeric `keyStatusUrl` passes. The identity line then interpolates whatever is there: `claims identity "bot-1" (robot)`, or `claims identity "named" (undefined)`. An empty `onBehalfOf` warns `claims to act for undefined with no verifiable delegation statement`.

`signer.id` is tested for truthiness. `""` writes no identity line. A single space writes one, with the space inside the quotes. `keyStatusUrl` uses the same test. `""` takes the no-endpoint sentence. The number `12` is truthy, so the detail is `check rotation/revocation at 12`.

## Identity is a claim about the key

When `signer.id` is set, the check is named `signature[i]:identity`, the group is `artifact-signatures`, and the status is **unknown**. The detail is fixed:

```
claims identity "<id>" (<kind>) — the signature proves the key, not the identity binding
```

The five kinds in the protocol are `wallet`, `organization`, `agent`, `human`, and `service`. The line prints the value on the object. It does not compare that value with the list. With no `id`, the line is absent. The public key remains the material the scheme verified. The [artifact signature](/glossary/artifact-signature) glossary is that split: a key signed, and the name beside the key is claimed.

The receipt on [/verify](/verify) places identity under **Artifact signatures · who signed**. Key status is its own section, after the receipts.

## Delegation is a warning or an unknown

`onBehalfOf` is `{ kind, id, authorization? }`. Delegation is a statement that the signer acts for someone else. The verifier reports it as claimed.

- No `authorization`, or an empty string. The line is a **warning**: `claims to act for <id> with no verifiable delegation statement`. The fixture above is this case, for `example.org`.
- A truthy `authorization`. The line is **unknown**: `carries a delegation statement for <id> — validate it out of band`. A string is preserved. A number is truthy, so `1` takes this branch. The verifier does not parse the statement.

The Agent Evidence Profile allows an agent key to sign `onBehalfOf` an organization. The profile checker does not read `onBehalfOf`. The signature line does.

## Key status stays unknown

Every artifact signature whose payload digest matched gets `signature[i]:key-status`, group `key-status`, status **unknown**.

- No URL, or an empty string: `no key-status endpoint declared — revocation cannot be checked from the envelope alone`.
- A truthy `keyStatusUrl`: `check rotation/revocation at <url>`.

`--online` does not change that line. Online mode talks to receipt adapters. The verify package has no fetch of a key-status URL. A URL that 404s, a URL that names a revoked key, and a URL that names a current key all produce the same unknown line, with the URL copied into the detail.

![A key-status card with status unknown and the line check rotation/revocation at a URL. A second card labeled Fetched is empty. Caption: The URL is copied, not fetched.](/blog/images/identity-url-copied.jpg)

An unsigned envelope writes `envelope is unsigned — integrity and timestamps only, no attribution` and writes no key-status line. There is no signer to ask about.

These unknown lines are why a signed envelope ordinarily comes back `valid-with-warnings`. `attested` is a separate flag. It is true when at least one artifact or envelope signature verified. The identity, delegation, and key-status lines do not set it. On the multi-signer fixture, `attested` is true and the status is still `valid-with-warnings`.

## A context miss skips the three lines

The verifier rebuilds the artifact signing payload and compares `payloadDigest` first. A mismatch fails `signature[i]` and `continue`s. The scheme check is skipped, and so are identity, delegation, and key status for that signature. The detail is:

```
payloadDigest does not match the canonical signing payload (context binding failed — wrong subject, claims, profile, purpose, or scope)
```

A scheme failure is different. The payload matched, so the three lines still run. The fixture `invalid-signature.json` is an ed25519 signature that does not verify. The report is **invalid**, `attested` is false, and the same identity, delegation, and key-status lines from the multi-signer fixture are still present. A failed signature still names the claimed identity. The claim is recorded. The key did not check out.

![Two columns. The left column shows a payload mismatch fail and no identity line. The right column shows a signature fail followed by identity unknown and key status unknown. Caption: A context miss skips these lines.](/blog/images/identity-mismatch-skips.jpg)

Each signature is walked on its own. On the multi-signer fixture, replacing the second signature with 64 zero bytes fails `signature[1]` and still writes that signature's identity, delegation, and key-status lines. `signature[0]` still passes. `attested` stays true, because one artifact signature verified. The overall status is **invalid**, because one check failed.

Envelope signatures are a different array. An envelope signature whose signer carries `id`, `onBehalfOf`, and `keyStatusUrl` produces `envelope-signature[i]` and nothing else from those fields. Identity, delegation, and key status stay on the artifact lines.

## A legacy package writes fewer of these lines

[A legacy package verifies as itself](/blog/a-legacy-package-verifies-as-itself) is the older format. After a matching `payloadHash`, that path writes no identity line, even when `signer.id` is set. Delegation is written only when `onBehalfOf` is present and `authorization` is absent: the same warning sentence as the envelope path. An `authorization` string produces no delegation line. Key status is still unknown. The no-endpoint sentence ends with `from the package alone`.

## Check one on your own machine

[/verify](/verify) takes the envelope and asks for no account and no wallet. The same verifier is the CLI:

```sh
fileonchain verify agent-profile-multi-signer.json --json
```

On that fixture, `signature[1]:identity` is unknown, `signature[1]:delegation` is a warning, and both `signature[0]:key-status` and `signature[1]:key-status` are unknown. `--online` leaves those four lines as they are. Pass `--artifact` when you want the subject digest recomputed from the file in front of you.

![A laptop showing a receipt headed valid-with-warnings, with identity unknown and key status unknown. Caption: Checked on this machine.](/blog/images/identity-local-check.jpg)

The [report guide](/guides/read-a-verification-report) is the reading order for every line. Locally verified evidence means the document's digests, keys, and receipts were checked. A claimed identity, a delegation, and a key-status URL remain statements beside the key. A signature establishes a key.
