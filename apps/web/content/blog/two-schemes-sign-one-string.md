---
title: Two schemes sign one string
description: EIP-191 and ed25519 sign the same canonical string. The key and signature encodings differ, and a lenient ed25519 hex form fails the check.
date: 2026-12-17
author: Marc-Aurèle Besner
tags: protocol, verifier
---

An evidence envelope names a signature scheme on the signer. The reference verifier implements two, `eip191` and `ed25519`. Both receive one canonical string. The bytes that enter the signature algorithm, and the hex the verifier accepts, depend on the scheme.

[A signature cannot change its context](/blog/a-signature-cannot-change-its-context) is how that string is built, and why a changed purpose, profile, subject, claims, or scope fails before any cryptography. [A digest sees canonical JSON](/blog/a-digest-sees-canonical-json) is the encoding of the string. This post starts at the next line: `payloadDigest` matches, and `verifySchemeSignature` runs.

![Two cards labeled eip191 and ed25519, both fed by one card titled Canonical string. Caption: One string, two schemes.](/blog/images/two-schemes-one-string.jpg)

## The string the scheme receives

`verifySchemeSignature` is in `@fileonchain/verify`. Its arguments are the signer, the canonical payload string, and the signature hex. Artifact signatures pass the artifact signing payload. Envelope signatures pass the envelope signing payload. The function checks the string it was given.

For a subject that is only a type and a URI, the artifact string is:

```json
{"protocol":"fileonchain-evidence","purpose":"artifact","subject":{"type":"resource","uri":"https://example.com/report.md"},"version":1}
```

`payloadDigest` is the SHA-256 of that UTF-8 string, as 64 lowercase hex characters. The verifier rebuilds the string from the envelope and hashes it again. The scheme check runs when the two digests are equal. When they differ, `signature[i]` fails with the context-binding detail, and the scheme check is skipped. An envelope signature follows the same order: a `payloadDigest` that differs from this envelope's digest fails `envelope-signature[i]` before the scheme is consulted.

The signer records the algorithm:

```json
{
  "kind": "agent",
  "publicKey": "3b6a27bc…d2a3",
  "scheme": "ed25519"
}
```

```json
{
  "kind": "wallet",
  "publicKey": "0x1111111111111111111111111111111111111111",
  "scheme": "eip191"
}
```

`kind` is `wallet`, `organization`, `agent`, `human`, or `service`. The scheme check uses `scheme`, `publicKey`, and the signature hex. When `signer.id` is set, a separate identity line quotes the kind and stays unknown. The scheme line names the key.

## Two algorithms, two byte strings

ed25519 signs the UTF-8 bytes of the canonical string. The shape in the reference SDK's end-to-end test is `ed25519.sign` over `TextEncoder.encode(payload)`, with `bytesToHex` writing the 64-byte signature as lowercase hex. Verification calls `ed25519.verify` on that signature, those UTF-8 bytes, and the public key, with `zip215` set to `false`. That setting is strict RFC 8032. It rejects a non-canonical encoding that a consensus-lenient verifier would accept.

EIP-191 receives the same canonical string and signs a prefixed encoding of it. The verifier passes the string to viem's `verifyMessage` as `message`, along with `signer.publicKey` as the address. Personal sign builds the prefixed message as the byte `0x19`, the text `Ethereum Signed Message:`, a newline, and the decimal length of the string's UTF-8 bytes, followed by the string itself. Those bytes are hashed with keccak256, and the signature is recovered to an address. The check passes when that address is `signer.publicKey`.

A pass reads `EIP-191 signature by <address>`. A recovery that lands on a different address reads `EIP-191 signature does not recover to <address>`.

![Two cards, each with a green pass pill. ed25519 lists canonical string, UTF-8 bytes, and a 64-byte signature. EIP-191 lists canonical string, prefixed message, and a recovered address. Caption: The string is shared. The signed bytes are not.](/blog/images/two-schemes-different-bytes.jpg)

A signature verifies under the scheme that produced it. An ed25519 signature presented with `scheme` set to `eip191` fails recovery. A standard EIP-191 signature is 65 bytes, 130 hex characters. The ed25519 rule accepts 64 bytes, 128 hex characters, so that signature fails the length check before `ed25519.verify` runs.

## The hex has to be exact for ed25519

Schema validation is earlier, and it checks a shorter list. On an artifact signature it requires a `publicKey`, a `scheme` of `eip191` or `ed25519`, a `payloadDigest` of 64 lowercase hex characters, and a non-empty `signature` string. Any spelling of that signature string satisfies the schema. Case, length, and a `0x` prefix belong to the scheme check, which runs only after the payload digest has matched.

ed25519 then applies two patterns, public key first. The key must match `^[0-9a-f]{64}$`: 32 bytes, lowercase hex, no `0x` prefix. The signature must match `^[0-9a-f]{128}$`: 64 bytes, the same constraints. The first mismatch returns, so a bad key is reported on its own.

- Uppercase, a `0x` prefix, or the wrong length on the public key fails with `ed25519 public key must be 64 lowercase hex chars (32 bytes, no 0x prefix, no uppercase)`.
- The same three faults on the signature fail with `ed25519 signature must be 128 lowercase hex chars (64 bytes, no 0x prefix, no uppercase)`.
- Both patterns match and the cryptography fails: `ed25519 signature invalid for <publicKey>`.
- Both match and the cryptography passes: `ed25519 signature by <publicKey>`.

`bytesToHex` in `@fileonchain/protocol` emits lowercase hex with no prefix, which is the form those patterns accept. The decoder underneath, `hexToBytes`, would accept uppercase and a `0x` prefix. The patterns run first, so one ed25519 signature record has a single accepted spelling. An uppercased public key still passes the schema. `signature[0]` then fails with the public-key detail, and the report is invalid.

EIP-191 handles a prefix by adding one. When the signature string does not already start with `0x`, the verifier prepends `0x` and then calls `verifyMessage`. This branch has no lowercase-hex pattern.

![Two cards. EIP-191 shows signature with a green pill reading 0x optional. ed25519 shows lowercase hex with a green pill reading exact, and uppercase with a red pill reading fail. Caption: The hex is not interchangeable.](/blog/images/two-schemes-encodings.jpg)

When an artifact signature's `purpose` is present and is something other than `"artifact"`, the scheme detail gains a suffix: ` · purpose "approval"`. The default purpose adds nothing to the line. An envelope signature uses the same scheme sentence, with `assembler: ` in front. A passing ed25519 envelope signature reads `assembler: ed25519 signature by <publicKey>`.

## An unknown scheme fails closed

An artifact signature whose `scheme` is neither `eip191` nor `ed25519` fails validation. The error is `signatures[0].signer.scheme unknown`. Any schema error ends the report as one `schema` line, and `verifySchemeSignature` is not called. [A schema miss is one line](/blog/a-schema-miss-is-one-line) describes that stop. The protocol chooses the failure on purpose: a scheme this version does not implement stays out of the attribution layer.

`validateEnvelope` checks that `envelope.signatures` is an array, and it leaves each entry's scheme for the signature check. An unknown scheme there reaches `verifySchemeSignature`, which returns `unknown scheme "<name>"`. `envelope-signature[i]` fails. The detail is `assembler: unknown scheme "<name>"`.

![A card titled Where the check stops. Rows: uppercase key with a red fail pill, digest mismatch with a gray skipped pill, and unknown scheme with a red schema pill. Caption: Three different stops.](/blog/images/two-schemes-where-it-fails.jpg)

## Both schemes can sign one payload

An envelope may carry several artifact signatures over one payload digest. An agent key can sign with ed25519 and a wallet can sign with EIP-191. Each signature has its own signer and its own signature hex. Purpose and scope sit on the signature and inside the canonical string, so a different purpose is a different string and a different `payloadDigest`. Two signatures that share the purpose, the scope, the subject, the claims, and the profile share one string.

`@fileonchain/sdk/evidence` builds those signatures from an `EvidenceSigner`: the signer identity, and `sign(payload)`, which is called with the canonical string and returns hex. `createEvidence` hashes the subject bytes, calls `signArtifact` once for the signers you pass, and writes the same `payloadDigest` on each of them.

```ts
import { ed25519 } from "@noble/curves/ed25519.js";
import { bytesToHex } from "@fileonchain/protocol";
import { createEvidence, type EvidenceSigner } from "@fileonchain/sdk/evidence";

// seed is the producer's 32-byte ed25519 secret.
// subjectBytes are the artifact.
const encoder = new TextEncoder();
const agentSigner: EvidenceSigner = {
  signer: {
    kind: "agent",
    publicKey: bytesToHex(ed25519.getPublicKey(seed)),
    scheme: "ed25519",
  },
  sign: (payload) => bytesToHex(ed25519.sign(encoder.encode(payload), seed)),
};

const envelope = await createEvidence({
  subjectBytes,
  signers: [agentSigner],
});
```

The public key on the envelope is 32 bytes of lowercase hex. The signature is 64 bytes, in the same encoding. An EIP-191 signer implements `sign` with personal-sign over that same `payload` string, and puts the wallet address in `publicKey`.

## Check one on your own machine

[/verify](/verify) takes the envelope and asks for no account and no wallet. The CLI is the same verifier:

```sh
fileonchain verify envelope.evidence.json --json
```

When the context still matches, `signature[0]` is the scheme check, and the detail names EIP-191 or ed25519 and the key. When the payload digest has changed, the detail is the context-binding failure, and the scheme sentence is absent. When an ed25519 key or signature is uppercase or `0x`-prefixed, the line fails with the encoding detail, which means the digest already matched.

A passing scheme check means this key signed this string under this scheme. The signature establishes a key. Identity, delegation, and key status remain separate lines. [A signature cannot change its context](/blog/a-signature-cannot-change-its-context) is what those lines say.
