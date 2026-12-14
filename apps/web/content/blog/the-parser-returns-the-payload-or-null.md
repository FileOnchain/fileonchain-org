---
title: The parser returns the payload or null
description: The anchor parser returns a file anchor or a chunk, or null. Builders throw when an input is illegal. A manifest payload uses a different function.
date: 2026-12-14
author: Marc-Aurèle Besner
tags: protocol, verifier
---

`parseAnchorPayload` returns the object, or `null`. The function is in `@fileonchain/utils`. A file anchor and a chunk are the two payloads it accepts. A string that fails the gates below comes back as `null`, and the function does not throw.

Family clients write that string into a transaction. Readers call `parseAnchorPayload` on it. The reference verifier calls it from the EVM online check, on the `uri` argument of a FileRegistry anchor. [A settlement receipt names a transaction](/blog/a-settlement-receipt-names-a-transaction) is that check. [The bytes can stay where they are](/blog/the-bytes-can-stay-where-they-are) is what a chunk is for when the bytes ride along.

![A card titled Parser. One row reads payload with a green returned pill. One row reads anything else with a gray null pill. Caption: The object, or null.](/blog/images/parser-or-null.jpg)

## Two operations

`op` is the string `anchor` or the string `chunk`. The comparison is exact. `Anchor` is `null`. A missing `op` is `null`.

A file anchor has this shape. The `cid` below is abbreviated. The pattern in the next section is what the function tests.

```json
{
  "p": "fileonchain",
  "v": 1,
  "op": "anchor",
  "cid": "bafyrei…"
}
```

A chunk has this shape.

```json
{
  "p": "fileonchain",
  "v": 1,
  "op": "chunk",
  "cid": "bafyrei…",
  "fileCid": "bafyrei…",
  "idx": 0,
  "total": 1
}
```

`sha256`, `uri`, and `pid` may sit on a file anchor. `next` and `d` may sit on a chunk. For `op` set to `anchor`, the parser does not read those fields. They stay on the object it returns.

![Two cards. The anchor card lists cid. The chunk card lists cid, fileCid, idx, and total. Caption: Two operations.](/blog/images/parser-two-ops.jpg)

## Three gates, then the operation

Every accepted payload passes three gates. `op` is considered after them.

`p` is the string `fileonchain`. `FileOnChain` is `null`.

`v` is the number `1`. The string `"1"` is `null`. In JSON, `1.0` is the number `1`, so a file that spells the version that way still passes this gate.

`cid` is a string, and `isValidCID` accepts it. The test is this pattern, applied to the trimmed string:

```
^b[a-z2-7]{58,120}$
```

That is CIDv1 base32 as this helper recognizes it: a leading `b`, then 58 to 120 characters from `a`–`z` and `2`–`7`. The digits `0`, `1`, `8`, and `9` are outside the pattern. Uppercase is outside it. Fifty-seven characters after the `b` fail. One hundred twenty characters after the `b` pass. Base58 and base16 CIDs fail this helper. It does not decode a multihash.

The test trims. The object the parser returns keeps the original `cid`, including surrounding whitespace when the trimmed form matched. `buildFileAnchorPayload` stores `cid.trim()`. `buildChunkAnchorPayload` stores `chunk.cid` and `fileCid` as they were passed, once `isValidCID` has accepted the trimmed form.

The string is ordinary JSON. Whitespace and key order are both accepted. This is a different encoding from the canonical JSON that evidence digests use, and this function does not run the evidence wire-form scan. [A digest sees canonical JSON](/blog/a-digest-sees-canonical-json) is that scan. A duplicate key fails an evidence envelope there. Here, `JSON.parse` keeps the last value of a duplicate key, and the gates run on that object. A string that is not JSON returns `null`.

## A chunk index sits inside the total

A chunk has further gates.

`fileCid` is a string that passes the same CID test.

`idx` and `total` are numbers. Each has to satisfy `Number.isSafeInteger`, and each has to be at least 0. `idx` has to be strictly less than `total`.

A one-chunk file is index 0 and total 1. Index 1 and total 1 is `null`. A total of 0 is `null`: no index is both at least 0 and less than 0. A fractional `idx` or `total` is `null`. A value past the safe-integer range is `null`. The string `"0"` is `null`, because it is not a number.

When the key `d` is present, its value is a string of at most 100,000 characters. `null` under that key makes the function return `null`. A missing `d` is accepted: the chunk names its place, and the bytes are elsewhere. The parser does not decode the base64, and it does not compare a decoded length with the 64 KiB chunk cap. That cap is `MAX_CHUNK_DATA_BYTES`, in the storage budgets. The 100,000-character bound is this function's limit on the string. The [storage post](/blog/the-bytes-can-stay-where-they-are) is how a storage-capable system embeds `d`.

`next` is not checked. A last chunk omits it. A `next` that is not a CID still returns the object.

Each payload is judged alone. The parser does not ask the indexes of a file to be a permutation of `0` through `total - 1`.

![A card titled Chunk. The rule is idx less than total. Index 0 of total 1 is returned. Index 1 of total 1 is null. Caption: The index sits inside the total.](/blog/images/parser-index-inside-total.jpg)

## The builder throws

`buildFileAnchorPayload` and `buildChunkAnchorPayload` are the writers. They throw. The parser returns `null`. A string the builder refuses can still be the string a transaction carries. The parser is the reader.

A file builder throws one of these. The value, or the measured length, is filled in.

```
"bafy" is not a valid CIDv1 base32 string.
```

```
"ABCD" is not a 64-char lowercase hex SHA-256.
```

```
Anchor uri is 2049 chars; the maximum is 2048.
```

```
Platform id is 65 chars; the maximum is 64.
```

An empty `sha256`, an empty `uri`, and an empty platform id are omitted. They do not throw. A `sha256` the builder accepts is 64 lowercase hex characters. A uri of 2,048 characters is stored. A uri of 2,049 characters throws the uri sentence above. A platform id of 64 characters is stored. A platform id of 65 characters throws the platform-id sentence above. The parser applies none of those three limits. Uppercase hex, a short string, or a number under `sha256` still returns the file-anchor object. A longer uri does too. A longer platform id does too.

`pid` on the payload is that platform id. It is integrator attribution, carried the same way on every family, and it confers no fee.

The chunk builder throws the CID sentence for `chunk.cid`, for `fileCid`, and for `nextCid` when `nextCid` is set. It does not compare `idx` with `total`, and it does not measure `d`. It will serialize an index of -1 and a total of 0. `parseAnchorPayload` returns `null` for that string.

![Two cards. The builder card has a red throws pill. The parser card has a gray null pill. Caption: The builder throws.](/blog/images/parser-builder-throws.jpg)

`buildChunkedAnchorPayloads` writes every chunk, then the file anchor. The file anchor is last so an indexer sees it after the chunks it names. `total` on each chunk is the length of that array. `idx` is `chunk.index`. The helper does not rewrite the index to the array position. The parser then applies the index rule to each string on its own.

Which networks the webapp writes, and how far each integration has gone, is the [integrations](/integrations) page. The settlement post names that set at its current integration status.

## A manifest uses a different function

`buildManifest`, in the same package, writes `op` set to `manifest`, with the same `p` and the same `v`. `parseAnchorPayload` returns `null` for that string. The reader is `parseManifestAnchorPayload`.

That function returns the object when `op` is `manifest`, `root` is a string, and `count` is a number. A file anchor fails it, because `op` is `anchor`. A fractional `count` passes. An empty `root` passes. `mh` and `sid` are left unread. The tree `buildManifest` builds is the older one. [An inclusion receipt carries one leaf's path](/blog/an-inclusion-receipt-carries-one-leafs-path) keeps that tree on the legacy adapter, and it already notes that this helper emits `op` set to `manifest`.

![Two cards for an op of manifest. The anchor parser card shows null. The manifest parser card shows returned. Caption: A manifest has its own parser.](/blog/images/parser-manifest-separate.jpg)

## What the online check does with the object

`confirmEvmAnchorOnline` calls `parseAnchorPayload` after the calldata has decoded as a FileRegistry `anchorChunk` or `anchorCID`. The argument is the `uri`. `null` fails the check. The detail is this sentence:

```
on-chain calldata carries no fileonchain anchor payload — the receipt cannot be bound to this evidence
```

A manifest payload takes that path. Calldata that does not decode as those two calls fails earlier, and this function is not called. The settlement post is the rest of that check: the transaction hash, the receipt status, the block number, and the binding.

When the parse succeeds, the bound values depend on `op`.

- For `anchor`, the list is the `cid`, plus `sha256` when that field is truthy. An empty string is left off. A truthy value that is not a string is included. The parser did not require hex.
- For `chunk`, the list is the `cid` and the `fileCid`. A `sha256` on a chunk is not a bound value.

A pass on that check means inclusion at the moment of the check. The settlement post says so, and it says finality is the system's own depth. Parsing the string decides whether the payload is one of these two shapes. The parse does not, by itself, establish that a settlement system accepted it.

Offline, the settlement adapter does not call this function. A `txHash` stays a pointer. An online check for a family other than EVM does not call it either. That result stays unknown, with an explorer URL when the chain is in the registry.

## Check one on your own machine

`fileonchain verify` reaches this function when `--online` is set and a settlement receipt resolves to an EVM chain. The CLI uses the public endpoint on that chain entry. Callers of `verifyEnvelope` can pass `endpoints`, keyed by system id or chain id, and those replace the public endpoint.

```sh
fileonchain verify archive.evidence.json --online --json
```

[/verify](/verify) is the same switch, off by default. Once the calldata has decoded, a `null` from this parser is the fail line above. The receipt stamps the verifier's status for the whole report. Offline, the same receipt is unknown, and this parser does not run.
