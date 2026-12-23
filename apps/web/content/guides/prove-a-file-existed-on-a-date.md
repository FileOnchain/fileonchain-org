---
title: How to prove a file existed on a certain date
seo: Prove a File Existed on a Certain Date
description: Hash the file, record the hash in a public blockchain transaction, and keep the original bytes. The block time then shows the file existed by that date.
answer: Hash the file, record that hash in a public blockchain transaction, and keep the original file unchanged. Anyone can later hash the file again and see that the same value was already public at the block's time. This shows the file existed no later than that moment. It does not show who wrote it or whether its contents are true.
updated: 2026-12-23
related: /compare/fileonchain-vs-opentimestamps, /compare/fileonchain-vs-rfc-3161-timestamping, /guides/timestamp-many-files-at-once, /tools/file-hash
---

## Why a hash is enough

A [SHA-256 digest](/glossary/sha-256-digest) is a 64-character fingerprint of the exact bytes of a file. Change one byte and the digest changes completely. Finding a different file with the same digest is not practical with any known technique. So a digest that was public on a given day stands in for the file itself, and the file can stay private.

The date has to come from somewhere other than you. File metadata, email headers, and your own server logs can all be edited. A block time is set by a public network, and other people hold copies of it.

## Steps

1. **Freeze the file.** Export the final version. Do not open and save it again afterwards, because many editors rewrite metadata on save and that changes the digest.
2. **Seal it.** Open the [upload page](/upload-file), drop the file, and choose **Anchor only** under "Where the bytes live". Hashing happens in your browser and the bytes are not uploaded.
3. **Pick a network and sign.** Autonomys and Solana are the mainnets open for uploads today. Testnets are useful for a trial run, but do not rely on one for evidence you need to keep.
4. **Download the evidence file.** When the transaction lands, the page offers `evidence.json`. It holds the file's digest, its [CID](/glossary/cid), and a [settlement receipt](/glossary/settlement-receipt) naming the transaction.
5. **Store the original and the evidence file together**, in at least two places. Without the original bytes, the digest has nothing to match.

## How someone checks it later

They need the original file and the evidence file. They do not need an account or your cooperation.

1. Open the [verifier](/verify), load `evidence.json`, and add the original file. The `subject-sha256` line passes only when the bytes match.
2. Follow the transaction link in the report to a block explorer. Compare the CID in the transaction with the one in the evidence file, and read the block time.

Step 2 matters. Offline, a transaction hash is only a pointer, and the verifier reports it as `unknown` rather than passing it. The online check can currently decode anchors on EVM networks. For Autonomys and Solana it links to the explorer and leaves the reading to you.

## Put the digest itself on chain

The upload page writes the file's CID into the transaction. The CID is derived from the file's hash, but recomputing it takes the same chunking rules. If you want a reviewer to compare a plain SHA-256 value directly, use the [SDK](/docs) and pass `sha256` to `anchorChunkedFile` on Solana or Substrate networks. The payload then carries the digest in readable JSON:

```json
{
  "p": "fileonchain",
  "v": 1,
  "op": "anchor",
  "cid": "bafkr…",
  "sha256": "cf3315e196480491a6eb663f80effcca46536d8c9a9a181ff49d900a4253e3de"
}
```

## What the result shows, and what it does not

| Question | Answered? |
| --- | --- |
| Did these exact bytes exist by the block time? | Yes |
| Has the file changed since? | Yes, by hashing it again |
| When was the file first created? | No. It could be older than the anchor |
| Who wrote it? | No. A signature shows which key signed, and a key is not a person |
| Is the content true or legally valid? | No |

If the date matters for a legal matter, ask a lawyer in that jurisdiction what form of timestamp they need. Some processes ask for a [timestamp from a named authority](/compare/fileonchain-vs-rfc-3161-timestamping).

## Common mistakes

- **Keeping only the hash.** The digest cannot be turned back into the file.
- **Sealing a draft.** Each version has its own digest, so seal the version you will need to show.
- **Sending the file through a service that recompresses it.** Chat apps often re-encode images and video. Send the original in an archive.
- **Waiting.** The proof starts at the block time. It cannot be backdated.
