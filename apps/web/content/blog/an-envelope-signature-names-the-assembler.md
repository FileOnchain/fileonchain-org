---
title: An envelope signature names the assembler
description: An envelope signature covers the stored digest. The schema checks the signatures array. Identity and key status stay on the artifact lines.
date: 2026-12-21
author: Marc-Aurèle Besner
tags: protocol, verifier
---

An envelope signature answers who assembled the complete envelope, receipts included. The string that gets signed is short. It names the protocol, the version, the purpose `envelope`, and the digest stored on the envelope. The subject, the claims, and the receipts are already inside that digest.

[What an evidence envelope proves](/blog/what-an-evidence-envelope-proves) separates an artifact signature from an envelope signature. [A signed digest binds the receipts](/blog/a-signed-digest-binds-the-receipts) is the digest those receipts sit in, and the four ways the digest line can come out. [A signature cannot change its context](/blog/a-signature-cannot-change-its-context) is the longer payload an artifact signature covers. This post is the envelope signature itself: the payload, the schema gate, and the lines the reference verifier writes.

![A card titled Envelope signing payload listing protocol, version, purpose envelope, and envelopeDigest. Caption: Four members, and the digest.](/blog/images/assembler-four-members.jpg)

## The payload is four members

The reference function is `envelopeSigningPayload` in `@fileonchain/protocol`. It takes the envelope digest as 64 lowercase hex characters and returns canonical JSON: object keys sorted by UTF-16 code unit, no insignificant whitespace, UTF-8. For the digest on the conformance fixture `full-receipts-envelope-signed.json`, the string is:

```json
{"envelopeDigest":{"sha256":"19d6b2c22232c9815903a9152d48773346d8c49646fda7b7b0d286f35e3a91a8"},"protocol":"fileonchain-evidence","purpose":"envelope","version":1}
```

`payloadDigest` on the signature is the SHA-256 of that string. On the same fixture the value is:

```
f1bf392adc924af471519614266e46b0fbe2205f35d5459c8bcf413072207732
```

The signer signs the string. The verifier rebuilds the string from the digest stored in `envelope.digest.sha256`.

The purpose is the constant `"envelope"`. An envelope signature has no `purpose` field and no `scope` field. An extra `purpose` written onto the signature object is ignored, and a matching signature still verifies. Profile, subject, and claims stay out of this string. They were covered when the artifact was signed, and they are covered again because the envelope digest hashes them.

`signedAt` is an asserted time. The schema does not read it. The value `yesterday` still validates, and a matching signature still passes.

## The schema checks the array

`validateEnvelope` walks artifact signatures one by one. Each one needs a `signer.publicKey`, a scheme of `eip191` or `ed25519`, a `payloadDigest` of 64 lowercase hex characters, and a non-empty `signature`.

The finalization block is a shorter gate. When `envelope` is present, the digest must match `^[0-9a-f]{64}$`, and `envelope.signatures` must be an array. Uppercase hex on the digest fails with `envelope.digest.sha256 is not 64 hex chars`. A `signatures` value of `null` fails with `envelope.signatures must be an array`. `verifyEvidenceJson`, the path used by [/verify](/verify) and `fileonchain verify`, then collapses that failure into the one schema line described in [A schema miss is one line](/blog/a-schema-miss-is-one-line).

The members of the array are left for the signature check. An empty object `{}` passes `validateEnvelope`. A signature with no `signer` passes. A scheme of `rsa` passes. An uppercase `payloadDigest` passes. An empty `publicKey` passes. An empty `signature` string passes. Each of those documents reaches `verifyEnvelope`.

![Two cards. Schema lists a digest and a signatures array. Signature fields sit under a later check. Caption: The schema checks the array.](/blog/images/assembler-schema-array.jpg)

`buildEnvelope` calls the same validator, so it will stamp a digest onto an envelope whose `envelope.signatures` array is still empty. `signEnvelope` is the call that fills the array. On a draft it finalizes first. It then signs the digest already stored on the envelope. `addEnvelopeSignature` refuses a draft with `Cannot add an envelope signature to a draft — finalize first.`

## Each signature is one line

On a finalized envelope the verifier checks envelope signatures before it writes the digest line, then prints the digest line first. The signature lines follow, named `envelope-signature[0]`, `envelope-signature[1]`, and so on. The index is the position in `envelope.signatures`.

The check has two steps.

1. Compare `payloadDigest` with `envelopeSigningPayloadDigest` of the stored digest. A difference fails the line with `payloadDigest does not match this envelope's digest`, and the scheme check is skipped. An uppercase digest, a digest of 64 zeros, and a missing `payloadDigest` all land here.
2. Verify the signature over `envelopeSigningPayload` of the stored digest. A pass detail is `assembler: ` followed by the scheme line.

On the fixture that pass detail is:

```
assembler: ed25519 signature by ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c
```

A bad ed25519 signature fails with `assembler: ed25519 signature invalid for` and the public key. An unknown scheme fails with `assembler: unknown scheme "rsa"`. An empty ed25519 public key fails with the encoding sentence `ed25519 public key must be 64 lowercase hex chars (32 bytes, no 0x prefix, no uppercase)`. An empty signature string fails with the matching signature-length sentence.

A missing `signer`, on a signature whose `payloadDigest` still matches, throws while the scheme is read. The verifier catches that and fails the line with `Cannot read properties of undefined (reading 'scheme')`.

![A receipt line envelope-signature 0 marked PASS, detail starting with assembler and an ed25519 key. Caption: The line starts with assembler.](/blog/images/assembler-line.jpg)

When the array is empty, the verifier writes one line named `envelope-signatures`, status unknown, detail `no envelope signatures — nobody attests to the assembled envelope as a whole`. A draft has no `envelope` member, so none of these lines appear. The digest line is the draft warning, and the status is **incomplete**.

## The digest line counts valid signatures

The digest line passes only when the computed digest matches the stored digest and at least one envelope signature verified. The detail says how many valid envelope signatures cover it.

One failing signature does not undo a sibling that passed. With two envelope signatures, the first valid and the second invalid, the digest line still passes and names one valid envelope signature. The second line fails. Any failed check makes the report **invalid**.

A matching digest with zero valid envelope signatures is the unsigned warning from the digest post. The digest is self-consistent. Anyone who can edit the envelope can recompute it.

## Key status stays on the artifact

Artifact signatures emit three further lines when the `payloadDigest` matches: identity when `signer.id` is set, delegation when `onBehalfOf` is set, and key status on every artifact signature. Those lines are why a signed envelope ordinarily comes back **valid-with-warnings**.

Envelope signatures stop at the scheme line. The same signer object may carry `id`, `onBehalfOf`, and `keyStatusUrl`. The verifier writes `envelope-signature[0]` and nothing else for that signature. No `envelope-signature[0]:identity`, no delegation line, and no second key-status line. The key-status group still holds the artifact signature's line.

![Two columns. Artifact signatures show a pass, an identity unknown, and a key-status unknown. Envelope signatures show one pass line. Caption: Key status stays on the artifact.](/blog/images/assembler-artifact-lines.jpg)

`attested` is true when at least one check in `artifact-signatures` or `envelope-signatures` passed. A passing artifact signature is enough. A report can be **invalid** and still attested: a failed envelope signature leaves a passing artifact signature in place, and `attested` stays true.

A signature establishes a key. The identity binding, the delegation, and the revocation state remain the questions the artifact lines already mark unknown or warning.

## The signature covers the stored digest

The envelope signature is checked against the digest written on the envelope. The digest line is the check that this stored digest still matches the document.

Remove the artifact signatures from a finalized, envelope-signed fixture and leave the stored digest and the envelope signature in place. The computed digest changes. The digest line fails with `content changed after finalization`. The envelope signature line still passes, because `payloadDigest` still matches the stored digest and the key still signed that digest. The report is **invalid**. `attested` stays true.

![Two lines. Digest marked FAIL with content changed after finalization. Signature marked PASS with the word assembler. Caption: The stored digest can still verify.](/blog/images/assembler-digest-mismatch.jpg)

That split is the point of keeping the two lines apart. A passing envelope signature says this key signed this stored digest. The digest line says whether the document in front of the verifier still hashes to it. `finalizeEnvelope` restamps the digest and drops envelope signatures whose `payloadDigest` no longer matches. `signEnvelope` does not restamp a digest that is already present. After an edit, finalize again, then sign.

Envelope signatures live in the `envelope` member, outside the digested region. A second assembler can sign the same digest without changing it and without invalidating the first signature.

## Check one on your own machine

[/verify](/verify) takes the envelope and asks for no account and no wallet. The same verifier is the CLI:

```sh
fileonchain verify envelope.evidence.json --json
```

On a finalized envelope with a matching envelope signature, read `envelope-digest` and `envelope-signature[0]`. The digest line is the binding of the document. The signature line is the assembler, and its detail starts with `assembler:`. On an artifact signature, `signature[0]:key-status` is the revocation line. The envelope signature does not add another one.

Locally verified evidence is that report. An envelope signature says a key signed the stored digest of the assembled document. The claims inside the envelope remain assertions by their signers.
