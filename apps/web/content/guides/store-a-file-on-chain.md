---
title: How to store a file on a blockchain
seo: How to Store a File on a Blockchain
description: Split the file into chunks, put the bytes in transactions, and keep the file's CID to read it back. Includes transactions per MB for twelve chain families.
answer: Split the file into chunks, write each chunk's bytes into a transaction, and record a final entry that names the whole file. How practical that is depends on the network: 1 MiB takes 16 chunks on Autonomys and 4,096 on Solana. If you only need to prove the file existed, record its hash instead and keep the bytes yourself.
updated: 2026-12-30
related: /compare/fileonchain-vs-arweave, /tools/storage-calculator, /integrations/substrate, /compare/fileonchain-vs-ipfs, /guides/prove-a-file-existed-on-a-date
---

## Decide whether the bytes belong on chain

Most files do not need to be stored on a blockchain. Hash-only evidence is the default here because it costs one small entry and publishes nothing readable.

| You want to | Do this |
| --- | --- |
| Show a file existed and has not changed | [Record the hash only](/guides/prove-a-file-existed-on-a-date) |
| Let people fetch the file from a public network | Store the bytes on chain |
| Point to a copy you already host | Link it. The anchor carries the address and the hash |

Two warnings before you store anything:

- **It is public.** Anyone can read bytes in a public transaction. Do not store personal data, secrets, or anything you may have to delete.
- **It cannot be recalled.** There is no delete button for a confirmed transaction. If you encrypt first, losing the key makes the stored data unreadable for good.

## How many transactions a file needs

Every network limits how much data one transaction can carry. After the JSON wrapper and base64 encoding, this is the room left for your file in each chunk, using the limits built into the FileOnChain SDK:

| Network family | File bytes per chunk | Chunks for 1 MiB |
| --- | --- | --- |
| Substrate (Autonomys) | 65,536 | 16 |
| EVM | 65,536 | 16 |
| Aptos | 36,608 | 29 |
| Sui | 11,712 | 90 |
| NEAR | 11,264 | 94 |
| Starknet | 5,888 | 179 |
| Cardano | 5,888 | 179 |
| TRON | 1,280 | 820 |
| Hedera | 512 | 2,048 |
| TON | 448 | 2,341 |
| Solana | 256 | 4,096 |
| Cosmos Hub | None. A 256-byte memo is smaller than the wrapper | Not possible |

These are transport limits, not a list of networks you can use today. Only Autonomys, Solana, and a few testnets are open for uploads. The [integrations page](/integrations) shows the current status of each one, and the [storage calculator](/tools/storage-calculator) runs these numbers for any file size.

## Steps

1. Open the [upload page](/upload-file) and drop the file.
2. Under "Where the bytes live", choose **Store on-chain**. Autonomys is the suggested network because its anchors carry 64 KiB chunks and it is built for permanent storage.
3. Check the chunk count and the estimated cost, then approve in your wallet. Autonomys chunks are batched, so you sign fewer transactions than there are chunks.
4. Keep the file's CID and download `evidence.json`. The CID is how you find the file again, and the storage address looks like `fileonchain://substrate:autonomys-mainnet/<cid>`.

## Reading the file back

Each chunk names its position, the total, and the next chunk, so the file can be rebuilt by collecting the chunks in order and hashing the result. That works provided the network's storage history is still available. In practice you also want an indexer, such as the [explorer](/explorer), to find the chunks quickly.

Whatever copy you end up with, hash it and compare. The digest in the evidence file tells you whether the bytes are right, wherever they came from.
