---
title: A legacy package verifies as itself
description: A legacy-evidence-v1 package still verifies on its own. Migration copies its signatures into an extension and signs nothing.
date: 2026-11-30
author: Marc-Aurèle Besner
tags: protocol, verifier
---

A file produced before the protocol split is still a document you can check. It is not an evidence envelope. The reference verifier recognizes it, checks it with the rules of that older format, and leaves the result in the same report shape as an envelope.

[What an evidence envelope proves](/blog/what-an-evidence-envelope-proves) is the current document: subject, claims, two kinds of signature, and receipts. [A signature cannot change its context](/blog/a-signature-cannot-change-its-context) is the string an artifact signature covers on an envelope. This post is the other file, `legacy-evidence-v1`, and what `fileonchain migrate` does with it.

![Two cards. The left is labeled legacy-evidence-v1 and shows the field p. The right is labeled Evidence envelope and shows the field protocol. Caption: Same family name. Two documents.](/blog/images/legacy-two-documents.jpg)

## The field that chooses the path

`verifyEvidenceJson` in `@fileonchain/verify` takes the raw text. A string that is not JSON fails `schema` with `not valid JSON`, and the report is **invalid**. A string that parses, and that `scanWireJson` rejects, fails `wire-form` before either format is interpreted. [A digest sees canonical JSON](/blog/a-digest-sees-canonical-json) is that scan: a duplicate key inside one object, or a `__proto__` key, including a `\u` escape.

When the wire form is clean, the choice is one predicate, `isLegacyEvidencePackage`. It matches an object whose `p` is `"fileonchain-evidence"`, whose `v` is `1`, and whose `artifact` is an object. A current envelope carries `protocol` and `version`. It does not carry `p`, so it takes the envelope path.

```json
{
  "p": "fileonchain-evidence",
  "v": 1,
  "artifact": {
    "cid": "bafyreib…",
    "sha256": "9b2e71c4…aa",
    "name": "archive.tar"
  },
  "signatures": [],
  "storage": [],
  "settlements": [],
  "createdAt": "2026-10-13T00:00:00Z"
}
```

A match then goes through `parseEvidencePackage`, which runs `validateEvidencePackage` from `@fileonchain/utils`. When that list is non-empty, `verifyEvidenceJson` fails `schema` with one detail and stops. It does not include the list:

```
looks like legacy-evidence-v1 but fails its validation
```

`fileonchain verify` and [/verify](/verify) both call `verifyEvidenceJson`, so that is the line they show. A package that passes is handed to `verifyLegacyPackage`. New producers emit envelopes. The legacy path exists so a package that already exists stays checkable.

## What the schema requires

`validateEvidencePackage` is structural. `fileonchain migrate` prints this list when it refuses a package. `verifyLegacyPackage`, called with an object that fails the list, joins the same strings into the `schema` detail with `; `. These are the failures it names.

- `p` must be `"fileonchain-evidence"`. `v` must be `1`.
- `artifact.cid` must match a CIDv1 base32 string: a leading `b` and 58 to 120 characters from `a-z` and `2-7`. Otherwise the detail is `artifact.cid is not a valid CIDv1 base32 string`.
- `artifact.sha256` must be 64 lowercase hex characters.
- `signatures` must be an array. Each entry needs `signer.publicKey`, a scheme of `eip191` or `ed25519`, a `payloadHash` of 64 hex characters, and a non-empty `signature`.
- `storage` and `settlements` must be arrays. Each settlement needs a `chainId` string that contains `:`, and a non-empty `txHash`. A chain id with no colon fails as `settlements[i].chainId missing`.
- When `inclusion` is present, `root` is 64 hex characters, `leafIndex` is a non-negative integer, and `proof` is an array of 64-hex-character hashes.
- `createdAt` is required, and it must be an ISO 8601 timestamp with a time and a zone.

The schema check does not read `artifact.metadata`, `sessionId`, `signedAt`, or `storage[].mode`. A failure returns immediately. The report is **invalid**, and no subject, signature, or receipt line is emitted.

## The string a legacy signature covers

`signingPayload` in `@fileonchain/utils` is canonical JSON of four members at most: `p`, `v`, the whole `artifact` object, and `sessionId` when the package has one. `artifact.metadata`, when set, is part of that object. The type describes metadata values as strings, numbers, and booleans. The schema does not walk them. Whatever sits on `artifact` is inside the signed string.

```json
{"artifact":{"cid":"bafyreib…","name":"archive.tar","sha256":"9b2e71c4…aa"},"p":"fileonchain-evidence","v":1}
```

`payloadHash` is the SHA-256 of that string, 64 lowercase hex characters. Storage entries, settlement entries, and `inclusion` are outside it. They are recorded after signing, and each settlement is checked on its own system. `createdAt` and `signedAt` are outside it as well. `signedAt` is a time the signer wrote down.

![A card titled Signing payload listing p, v, artifact, and session, with storage, settlements, and inclusion sitting outside the card. Caption: Receipts sit outside the signature.](/blog/images/legacy-signing-payload.jpg)

The verifier rebuilds the string from the package. When `payloadHash` differs, `signature[i]` **fails** with `payloadHash does not match the canonical signing payload`, and the loop moves on. The cryptographic check is skipped, and so are the delegation and key-status lines for that signature. When the hash matches, the signature is checked under its scheme. A pass on that line is what makes the report `attested`.

`attested` means at least one artifact signature verified. The legacy path has no envelope signatures, so the summary records `envelopeSignatures` as `0`. A passing `signature[i]` is enough.

## What the report writes

With the artifact bytes in hand, `subject-sha256` passes when `sha256Hex` of those bytes equals `artifact.sha256`, and fails with `bytes hash to <digest>, package says <expected>` when it does not. With no bytes, the line is **skipped**: `no artifact bytes provided — integrity not checked`. There is no second subject line for a URI. The schema already required the sha256.

`subject-size` is emitted only when `byteLength` is set and the byte length differs: `bytes are <n> long, package says <byteLength>`. A matching length adds no line.

An empty `signatures` array warns `package is unsigned — integrity and timestamps only, no attribution`.

Signer fields are reported differently from the envelope path in [A signature cannot change its context](/blog/a-signature-cannot-change-its-context).

- A `signer.id` produces no identity line, including when the payload hash matches.
- `onBehalfOf` is read only after the payload hash matches. With no `authorization`, `signature[i]:delegation` warns `claims to act for <id> with no verifiable delegation statement`. An `authorization` string produces no delegation line. The string is not interpreted.
- `signature[i]:key-status` is **unknown** for each signature whose payload hash matched. With a `keyStatusUrl`, the detail is `check rotation/revocation at <url>`. Without one, it is `no key-status endpoint declared — revocation cannot be checked from the package alone`.

On a package that passed the schema check, the last line is `envelope-digest`, group `envelope`, status **warning**:

```
legacy format has no envelope digest — receipts are not cryptographically bound to the package; migrate to bind them
```

The legacy path does not mark the report incomplete. A schema-valid package with nothing failed is **valid-with-warnings**, because that digest warning is present on every such report. A matching signature adds a key-status unknown beside it. The status `valid` is not produced for this format. `ok` is true whenever nothing failed. `format` on the summary is `legacy-evidence-v1`. When the package has a `sessionId`, the summary copies it to `id`.

### Settlement, offline, is skipped

A legacy settlement line is named `settlement[i]`. There is one line per receipt. Offline, that line is **skipped**. When the chain id is in the registry, the detail is `offline — confirm at <explorer url>`. When it is not, the detail is `offline — unknown system <chainId>`.

An evidence envelope reports the same kind of receipt differently. Its offline adapter line is **unknown**, structure only, and a separate online line is skipped when you did not ask for it. [A settlement receipt names a transaction](/blog/a-settlement-receipt-names-a-transaction) is that envelope check. On a legacy package the single line is the skip.

![Two columns. The envelope column shows a settlement line with status unknown. The legacy column shows a settlement line with status skipped. Caption: Offline, a legacy settlement is skipped.](/blog/images/legacy-settlement-skipped.jpg)

`--online` asks for the confirmation. An EVM chain uses the same binding check as the envelope adapter: the transaction has to succeed, the block number has to match when the package names one, and the anchor payload has to reference the artifact sha256, the artifact CID, or the inclusion root. A non-EVM chain stays **unknown**, with `online confirmation for <family> is not built in — confirm at <explorer url>`. A chain id the registry does not know stays unknown, with `unknown system <chainId>`.

### Inclusion uses the older tree

When `inclusion` is set, the check is named `merkle-inclusion`. The leaf is `artifact.sha256`. The function is `verifyMerkleInclusion` from `@fileonchain/utils`: the leaf is the raw digest, and a trailing node is paired with itself. [An inclusion receipt carries one leaf's path](/blog/an-inclusion-receipt-carries-one-leafs-path) is the current tree, `fileonchain-merkle/v1`, which prefixes leaves and internal nodes and promotes a lone node. A legacy proof belongs on the older tree.

A path that misses the root **fails**: `inclusion proof does not reach the root`. A path that reaches the root stays a **pass** only when an online settlement check on the same package bound that root. The pass detail names the leaf index and says the root was anchored by a confirmed settlement receipt. Otherwise the line is **unknown**. Offline, the detail says the proof is self-consistent and the root is not anchored, and it ends with `(offline mode)`. Online, with no confirmed settlement binding the root, the detail says the root is not anchored by any confirmed settlement receipt. A package with no `inclusion` member emits no inclusion line.

### Storage

Each storage entry is `storage[i]`. The summary labels its adapter `legacy-evidence-v1`, with `adapterKnown` true. The package itself has no adapter id.

- `evidence-only` **passes**: `evidence-only: no bytes stored`.
- `onchain-storage` **passes** when `uri` parses as `fileonchain://<chainId>/<cid>`: the chain id is in the registry, and the CID is a CIDv1 base32 string. The detail is `bytes on <chainId>; reconstruction requires that system's history`. A URI that does not parse **fails**: `onchain-storage receipt has no valid fileonchain:// URI`.
- Any other mode, including `external-storage`, is **unknown** when `uri` is set: `external copy at <uri> — availability depends on the provider`. With no URI, it **fails**: `external-storage receipt has no URI`.

A storage object with no `mode` is not a schema error. The checker then uses the last of those three branches.

## Migration keeps the record

`fileonchain migrate` reads a legacy package and writes an evidence envelope. It does not edit the input file. With `--output` (or `-o`) it writes the envelope to that path and prints a note: the original signatures are preserved as legacy records, and they are not valid protocol artifact signatures. Without an output path, the envelope goes to stdout.

The command refuses a file that fails `isLegacyEvidencePackage`, with `input is not a legacy-evidence-v1 package`. It then runs `validateEvidencePackage` and refuses a failing package with `legacy package is invalid — refusing to migrate`. `migrateLegacyEvidence` runs a second check, `validateLegacyEvidencePackage`, and throws when that list is non-empty:

```
Refusing to migrate an invalid legacy-evidence-v1 package: …
```

That second check requires each storage `mode` to be one of `evidence-only`, `onchain-storage`, or `external-storage`. The CLI surfaces the throw as its error text.

What the function writes:

- `protocol` is `fileonchain-evidence` and `version` is `1`. The subject `type` is `artifact`. `digests.sha256` is the artifact sha256, `cid` is copied, `size` is `byteLength` when set, and `mediaType` and `name` are copied when set.
- `signatures` is an empty array. The legacy signatures signed `signingPayload`. That string is not the artifact signing payload, so they cannot verify as protocol signatures. They are stored verbatim.
- `claims["org.fileonchain.legacy"]` is set only when the package has `artifact.metadata` or a `sessionId`. Metadata is nested under `metadata`. The session id is `sessionId` beside it. No profile is set. On the migrated envelope that namespace is reported **unknown**: preserved, and not validated. [A signed claim is still an assertion](/blog/a-signed-claim-is-still-an-assertion) is that line, and it is also where extensions sit relative to a signature.
- Each storage entry becomes a receipt with adapter `fileonchain-storage-legacy/v1`. The payload is the original entry, including its `chainId` when it had one. `system`, when a chain id was set, comes from `legacyChainIdToSystem`.
- Each settlement becomes adapter `fileonchain-anchor-legacy/v1`. `system` uses the same mapping. When the family segment is `evm`, the system id is `eip155:` plus the next segment, so `evm:11155111` becomes `eip155:11155111`. Every other chain id is copied unchanged. The payload still carries the original `chainId`, which is what the adapter resolves first.
- An inclusion object becomes one receipt with adapter `fileonchain-merkle-legacy/v1`. `manifestHash`, when set, is copied as `manifestDigest`. The proof is not relabeled `fileonchain-merkle/v1`.
- `extensions["org.fileonchain.legacy"]` holds three things: a `migration` object (`from` is `legacy-evidence-v1`, `migratedAt` is the timestamp you passed, and a note that the signatures below are not valid protocol artifact signatures), the `signatures` array, and `original` with `p`, `v`, and `createdAt`. The CLI passes `migratedAt` from the clock at the moment of the command.
- `createdAt` is copied, and `finalizeEnvelope` stamps the envelope digest. The envelope signature list is empty.

![A legacy signature with a green verifies pill, an arrow labeled migrate, and an envelope whose signatures array is empty while an extension card holds the same signature with an amber record pill. Caption: The signature is kept. It does not verify.](/blog/images/legacy-migration-keeps-the-record.jpg)

Verify the migrated file and the report is about the new document. `artifact-signatures` warns that the envelope is unsigned. The digest matches and is **warning**, because nobody signed it. `envelope-signatures` is **unknown**: nobody attests to the assembled envelope. `attested` is false. A settlement receipt that was **skipped** on the legacy package is **unknown** offline on the envelope, which is the adapter rule from the settlement post. The inclusion check, when the proof matches the older tree, is the legacy Merkle adapter, and a self-consistent path is unknown until an online settlement check binds the root.

The original file is unchanged. Verify that file when you want the signature checked. The extension keeps the bytes of the old signature so a reader can see them. It does not make them pass.

## Check one on your own machine

[/verify](/verify) takes either document and asks for no account and no wallet. The same code is the CLI. Offline is the default.

```sh
fileonchain verify package.evidence.json --json
fileonchain verify package.evidence.json --artifact archive.tar --online --json
fileonchain migrate package.evidence.json -o envelope.evidence.json
```

On a legacy package, the schema line passes with this detail:

```
legacy-evidence-v1 package (consider `fileonchain migrate`)
```

The closing warning is the envelope-digest line quoted above. On the migrated envelope, `artifact-signatures` warns `envelope is unsigned — integrity and timestamps only, no attribution`, and the signature that used to attest sits in `extensions["org.fileonchain.legacy"]` as a record.

Locally verified evidence means the document in front of you was checked under the rules for its format. A signature on the legacy package establishes a key over `p`, `v`, and the artifact. A signature on an envelope establishes a key over the artifact signing payload. Migration produces the second document and signs nothing.
