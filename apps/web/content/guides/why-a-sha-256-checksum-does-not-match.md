---
title: Why a SHA-256 checksum does not match, and how to find the cause
seo: Why a SHA-256 Checksum Does Not Match
description: A checksum that fails usually means a cut-off download, the wrong file version, or changed line endings. Six causes, how to test each, and what to do next.
answer: A SHA-256 mismatch means the two files are not identical, even if they look the same. The usual causes are an incomplete download, a different version of the file, changed line endings, or an archive that was built again. Compare the file sizes first, because that rules out most of them.
updated: 2026-12-30
related: /tools/file-hash, /glossary/sha-256-digest, /guides/check-a-backup-is-complete-and-unchanged, /tools/json-canonicalizer
---

## Start with the size

Compare the exact size in bytes, not the rounded one a file manager shows.

```sh
# macOS
stat -f %z file.zip

# Linux
stat -c %s file.zip
```

| What you see | Likely cause |
| --- | --- |
| Your copy is smaller | The download stopped early |
| Your copy is a few KB and should be large | You saved an error or login page instead of the file |
| Sizes differ by a small amount | Line endings, a byte order mark, or edited metadata |
| Same size, different hash | A different build or version, or a damaged copy |

## Cause 1: you compared the wrong things

Check these before anything else:

- The published value may be SHA-1, SHA-512, or MD5. A SHA-256 value has exactly 64 characters.
- The checksum may belong to another version, or to the build for another processor.
- Some projects publish the hash of the archive, others the hash of the file inside it.
- Capital letters do not matter. Windows often prints the hash in capitals.

The [file hash checker](/tools/file-hash) ignores letter case and tells you if the value you pasted is not a SHA-256.

## Cause 2: invisible changes to a text file

All of these files show the word `hello` in an editor. Every hash is different:

| File contents | SHA-256 starts with |
| --- | --- |
| `hello` with no line ending | `2cf24dba5fb0a30e` |
| `hello` and a Unix line ending | `5891b5b522d5df08` |
| `hello` and a Windows line ending | `cd2eca3535741f27` |
| Byte order mark, `hello`, Unix line ending | `42c1e65b2c948bb7` |

Git can convert line endings when it checks out a file on Windows, and some editors add a final line ending when you save. To see what is really in a file, look at its bytes:

```sh
xxd file.txt | head
```

`0d 0a` is a Windows line ending, `0a` alone is a Unix one, and `ef bb bf` at the start is a byte order mark.

## Cause 3: accents stored in two ways

The word `café` can be stored with one character for `é`, or with a plain `e` followed by a combining accent. They look identical. The first hashes to `850f7dc4…` and the second to `81ef060b…`. This happens when text moves between systems or passes through a tool that normalizes it.

## Cause 4: the archive was rebuilt

A ZIP or gzip file stores the time of each file inside it. Compress the same folder twice, with a new file time in between, and you get two archives with the same contents and different hashes. We tested this with both formats.

So a checksum covers one archive, not "the same files zipped again". To compare contents, unpack both and compare the files. With gzip, `gzip -n` leaves the time out, and two runs then gave the same hash.

## Cause 5: something edited the file on the way

- Office suites and photo apps rewrite hidden metadata when you open and save.
- Chat apps and photo services recompress images and video.
- Security gateways can rewrite links or strip attachments.

Ask for the original again, sent inside an archive.

## Cause 6: the file was replaced

If the size looks right, the version is right, and a fresh download from the official site still fails, do not open the file. Tell the publisher, using contact details you find somewhere other than the download page. A mismatch cannot tell you whether it is a mistake or an attack.

## What a mismatch does not tell you

A hash shows that something changed. It cannot show what changed, how much, or who did it. One different byte and a completely different file look the same. To find the difference you need both files, and a tool such as `diff` for text or `cmp` for anything else.
