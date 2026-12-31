---
title: A storage URI names a registered chain
description: parseStorageUri returns a registered chain id and a CID, or null. An on-chain storage check passes when that URI parses. It does not fetch the bytes.
date: 2026-12-28
author: Marc-Aurèle Besner
tags: protocol, storage, verifier
---

An on-chain storage receipt points at a copy of the bytes with a `fileonchain://` URI. The reference function that reads that URI is `parseStorageUri` in `@fileonchain/utils`. It returns a chain id and a CID, or `null`. The storage adapter passes the offline check when the return value is an object. The check reads the URI. It does not open the chain, and it does not hash the bytes.

[The bytes can stay where they are](/blog/the-bytes-can-stay-where-they-are) is the three storage modes, and why hash-only evidence is a complete envelope. [The parser returns the payload or null](/blog/the-parser-returns-the-payload-or-null) is the other parser, the one that reads an anchor payload. This post is the storage URI: the two parts it names, the gates that return `null`, and what a pass is allowed to mean.

![A card titled Storage URI listing scheme fileonchain, chain id substrate:autonomys-mainnet, and a shortened CID. Caption: A chain id, then a CID.](/blog/images/storage-uri-two-parts.jpg)

## Two parts, after one prefix

The URI has the form `fileonchain://<chainId>/<cid>`. A well-formed example, using the CID from the conformance fixture `legacy-evidence-v1.json`, is:

```
fileonchain://substrate:autonomys-mainnet/bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy
```

`parseStorageUri` walks that string in order.

1. The string must start with `fileonchain://`. The scheme is exact. `FILEONCHAIN://` returns `null`. A leading space returns `null`. The function does not trim the URI.
2. The remainder is split at the last `/`. A missing slash, or a slash in the first position, returns `null`. `fileonchain://substrate:autonomys-mainnet` has no CID. `fileonchain:///bafkrei…` has an empty chain id.
3. The chain id must be an entry in the chain registry. `getChain` compares the id exactly. `evm:11155111` is Ethereum Sepolia. `EVM:11155111` is absent, and the parse returns `null`. An id the registry has never listed, such as `evm:999999`, returns `null`.
4. The CID must pass `isValidCID`. That test trims the string, then matches CIDv1 base32:

```
/^b[a-z2-7]{58,120}$/
```

The pattern wants a leading `b` and 58 to 120 characters from `a-z` and `2-7`. Uppercase fails. `0`, `1`, `8`, and `9` fail. A base58 CID fails. The function does not decode a multihash. [The CID glossary](/glossary/cid) is the identifier itself.

When every gate passes, the return value is `{ chainId, cid }`. The `cid` field is the slice from the URI, including any surrounding spaces. `isValidCID` trimmed that slice for the test. The returned string keeps the spaces.

```
fileonchain://substrate:autonomys-mainnet/bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy 
```

That URI, with a trailing space after the CID, parses. The returned `cid` still ends with the space. A query string does not: `?x=1` stays on the CID slice, the pattern fails, and the parse returns `null`. An extra path segment fails the same way, because the last slash leaves `extra` as the CID.

![A card titled parseStorageUri. A registered URI has a green returned pill. Anything else has a gray null pill. Caption: The parts, or null.](/blog/images/storage-uri-or-null.jpg)

## Registered is the chain test

`getChain` asks whether the id is in `packages/utils/src/chains.ts`. Rollout status, integration status, chunk embedding, and the per-family payload budget sit on that entry. The parser reads none of them.

These three URIs all parse, with the same CID as the example above.

- Autonomys mainnet, `substrate:autonomys-mainnet`. Status `active`, integration status `webapp-integrated`. The entry sets `embedsChunkData`. This is a launch storage system.
- Ethereum Sepolia, `evm:11155111`. Status `active`, integration status `testnet-deployed`. The entry does not set `embedsChunkData`.
- Cosmos Hub, `cosmos:cosmoshub-4`. Status `planned`, integration status `implemented`. `getChunkDataBudget` returns `null` for that family, so the transport cannot carry a chunk.

The parse succeeding on Cosmos Hub means the chain id is registered and the CID matches the pattern. It does not mean that network is open for uploads, and it does not mean a copy of the bytes is sitting there. The [integrations](/integrations) page lists every network at its current status. Whether a transport can carry chunk bytes is a separate fact from whether the URI parses.

![Two cards. Autonomys mainnet tagged active, and Cosmos Hub tagged planned, each with a green parse pill. Caption: Registered is enough to parse.](/blog/images/storage-uri-registry-only.jpg)

A chain id the registry does not know fails even when the CID is well formed. The same CID under `evm:999999` returns `null`.

## The builder checks the CID

`buildStorageUri` is the writer. It takes a chain id and a file CID, and it returns the URI string. It calls `isValidCID` on the CID. A CID that fails throws:

```
"<cid>" is not a valid CIDv1 base32 string.
```

A CID with a trailing space passes `isValidCID`, because that test trims. `buildStorageUri` then writes the original CID into the URI, space included. The chain id is copied as given. The builder does not call `getChain`. This call succeeds:

```ts
buildStorageUri("evm:not-a-chain", cid);
```

The string it returns starts with `fileonchain://evm:not-a-chain/`. `parseStorageUri` returns `null` for that string, because the chain id is absent from the registry. A producer who wants a URI the adapter will accept uses a registered chain id and a CID that already matches the pattern, with no surrounding space.

`storageReceipt` in `@fileonchain/sdk/evidence` copies the payload it is given onto a receipt with adapter `fileonchain-storage/v1`. It does not call `parseStorageUri`. The URI is checked later, when a verifier reads the envelope.

## The adapter passes on the parse

The reference verifier registers `fileonchain-storage/v1`. For `mode` set to `onchain-storage`, the offline check calls `parseStorageUri` on `payload.uri` when that value is truthy. A missing URI, an empty string, and a URI that returns `null` all fail with the same detail:

```
onchain-storage receipt has no valid fileonchain:// URI
```

A parse that returns an object passes. The detail names the chain id from the parse:

```
bytes on substrate:autonomys-mainnet; reconstruction requires that system's history to be available
```

The pass line does not repeat the CID. The summary copies `payload.uri` onto the receipt line as written.

The check leaves several neighboring fields alone.

- **Subject CID.** The adapter does not compare the URI's CID with `subject.cid`. An envelope whose subject CID is the fixture CID, and whose storage URI names `b` followed by 58 `a` characters, still passes the storage line.
- **Payload `chainId` and `txHashes`.** `storageReceipt` can record them beside the URI. The offline check reads `mode` and `uri`. A payload whose URI names Autonomys mainnet and whose `chainId` is `evm:11155111` still passes, and the detail still says `substrate:autonomys-mainnet`. The summary copies a non-empty string `chainId` onto the receipt line as `system`, so that line can name a different system from the pass detail.
- **Mode.** The schema requires the payload to be a non-null object. It does not read `mode`. A missing mode fails later, with `storage payload has no recognized mode`. An array payload passes the schema, because an array is an object, and then fails that same mode sentence.
- **URI type.** The schema does not require `uri` to be a string. A numeric `uri` is truthy, so the adapter calls `parseStorageUri` on it. The function calls `startsWith`, which throws `uri.startsWith is not a function`. `fileonchain verify` prints that message and exits 2, with no report.

`fileonchain-storage-legacy/v1` uses the same offline check. The pass detail is the same sentence.

The legacy package path is separate. [A legacy package verifies as itself](/blog/a-legacy-package-verifies-as-itself) is that format. Its on-chain storage pass reads `bytes on <chainId>; reconstruction requires that system's history`. The fail sentence matches the envelope path.

An `external-storage` receipt is a different mode. A `fileonchain://` URI stored under that mode stays **unknown**, with the external-copy detail. The adapter does not reclassify it as on-chain storage because the scheme happens to parse.

![A card titled Storage check. The storage offline line has a green pass pill, and a gray line reads bytes not fetched. Caption: A pass reads the URI.](/blog/images/storage-uri-pass-not-fetch.jpg)

## A pass is a well-formed pointer

The offline check confirms that the URI names a registered chain and a CID-shaped string. Reconstruction of the bytes uses that system's history, provided the history is available. Finding the chunk transactions quickly still normally means an indexer. Integrity stays with the subject digest. When the bytes are in hand, `--artifact` recomputes SHA-256 and compares it with the envelope.

The storage adapter defines no online check. Offline, the report has the `:offline` line and no `:online` line. Pass `--online` and the verifier adds `storage[0]:fileonchain-storage/v1:online` as **unknown**, detail `adapter defines no online check`. The bytes are still not fetched.

A trailing space on the CID does not change the offline result. The parse succeeds, the pass detail names the chain, and the summary URI still carries the space.

Reading the bytes back, hashing them, and comparing the digest is a step the relying party takes with the copy. The storage line says where the producer claimed that copy lives.

## Check one on your own machine

[/verify](/verify) takes the envelope and asks for no account and no wallet. The same verifier is the CLI:

```sh
fileonchain verify storage.evidence.json --json
```

On an envelope whose storage receipt carries the Autonomys URI above, find `storage[0]:fileonchain-storage/v1:offline`. A pass names `substrate:autonomys-mainnet`. Replace the chain id with `evm:999999`, or replace the URI with an `ipfs://` string, and that line fails with the invalid-URI sentence. The report is **invalid**, and the CLI exits 1. A passing storage line on an otherwise unsigned envelope still comes back `valid-with-warnings`, because the unsigned warning and the unsigned digest are still on the report.

![A laptop showing a receipt headed valid-with-warnings, with a storage pass, beside a card labeled fileonchain URI. Caption: Checked on this machine.](/blog/images/storage-uri-local-check.jpg)

The [storage receipt glossary](/glossary/storage-receipt) is the short form of the three modes. Locally verified evidence means the document's digests, keys, and receipts were checked. A storage URI names a registered chain and a CID. Whether a copy is still readable depends on that system's history.
