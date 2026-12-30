---
title: How to timestamp many files with one transaction
seo: Timestamp Many Files With One Transaction
description: List every file's SHA-256 in a manifest, seal only the manifest, and prove any single file later. Works for datasets, photo archives, and case folders.
answer: Write the SHA-256 digest of every file into one text file, called a manifest, and timestamp only the manifest. Any file whose digest is in the manifest existed by the time the manifest was recorded. Ten files or ten thousand still take one timestamp.
updated: 2026-12-30
related: /guides/prove-a-file-existed-on-a-date, /glossary/merkle-root, /blog/an-inclusion-receipt-carries-one-leafs-path, /guides/seal-a-github-release
---

## Make the manifest

From the top of the folder you want to cover:

```sh
# macOS
find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 shasum -a 256 > SHA256SUMS

# Linux
find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
```

Each line holds a digest and a path. Sorting keeps the result the same each time you run it on the same files.

## Seal the manifest

Seal `SHA256SUMS` the way you would [seal any single file](/guides/prove-a-file-existed-on-a-date): drop it on the [upload page](/upload-file), choose **Anchor only**, and keep the evidence file. Store the manifest next to the originals. If you lose it, the timestamp covers a list nobody can read.

## Prove one file later

1. Check the manifest against its evidence file in the [verifier](/verify).
2. Hash the single file with the [file hash checker](/tools/file-hash) or `shasum -a 256 <file>`.
3. Find that digest in the manifest.

To check everything at once, run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux.

## Manifest or Merkle tree?

A manifest has one drawback. To prove one file, you hand over the whole list, including the names and digests of every other file. A [Merkle tree](/glossary/merkle-root) avoids that: you record one root, and each file gets a short proof that reveals no other file's digest or name.

| | Manifest | Merkle tree |
| --- | --- | --- |
| Timestamps needed | One | One |
| Shown to prove one file | The full list | That file's proof only |
| Tools needed | Standard command-line tools | The [Merkle tree calculator](/tools/merkle-tree) or the SDK's `buildMerkleTree` |
| Proof size for 10,000 files | About 10,000 lines | 14 hashes at most |
| Best for | Releases, datasets, internal archives | Files belonging to different people |

The protocol supports Merkle proofs as [inclusion receipts](/glossary/inclusion-receipt). The verifier passes one only when a confirmed settlement check on an EVM network carries the same root. On other networks it reports the proof as `unknown` for now, so a manifest is the simpler choice today.

## Good to know

- **Adding a file later needs a new manifest** and a new timestamp. Keep the old pair, which still covers the earlier files.
- **File names are visible** to anyone you give the manifest to. Rename files first if the names are sensitive.
- **An empty or missing file goes unnoticed** unless you look. Compare the number of lines with the number of files you expected.
