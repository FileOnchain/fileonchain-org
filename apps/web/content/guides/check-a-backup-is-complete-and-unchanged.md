---
title: How to check that a backup is complete and unchanged
seo: Check a Backup Is Complete and Unchanged
description: Make a list of SHA-256 hashes from the original folder, then test the copy against it. Finds changed, missing, and extra files with standard commands.
answer: Before you copy a folder, save a list with the SHA-256 of every file in it. Run the same tool against the copy to find files that changed or went missing. Then compare the file lists, because the hash check alone does not notice extra files.
updated: 2026-12-30
related: /guides/timestamp-many-files-at-once, /guides/why-a-sha-256-checksum-does-not-match, /tools/file-hash, /glossary/tamper-evident
---

## 1. Make the list from the original

Run this inside the original folder. It writes the list next to the folder, so that the list does not include itself.

```sh
# macOS
find . -type f -print0 | sort -z | xargs -0 shasum -a 256 > ../SHA256SUMS

# Linux
find . -type f -print0 | sort -z | xargs -0 sha256sum > ../SHA256SUMS
```

Each line holds a hash and a path:

```text
2c8b08da5ce60398e1f19af0e5dccc744df274b826abe585eaba68c525434806  ./one.txt
```

## 2. Test the copy

Inside the copied folder, point the command at the list and show only the problems:

```sh
# macOS
shasum -a 256 -c /path/to/SHA256SUMS 2>/dev/null | grep -v ': OK$'

# Linux
sha256sum -c /path/to/SHA256SUMS 2>/dev/null | grep -v ': OK$'
```

No output means that every listed file is there and identical. In a test folder where we changed one file and removed another, it printed:

```text
./three.txt: FAILED open or read
./two.txt: FAILED
```

`FAILED open or read` means the file is missing or cannot be read. `FAILED` alone means the contents differ.

## 3. Look for extra files

The check reads the list, so it never mentions a file that is not on it. We added `extra.txt` to the copy and the command above said nothing. Compare the names as well:

```sh
find . -type f | LC_ALL=C sort > /tmp/have.txt
cut -c67- /path/to/SHA256SUMS | LC_ALL=C sort > /tmp/want.txt
comm -13 /tmp/want.txt /tmp/have.txt
```

This prints the files that are in the copy and not on the list. In our test, that was `./extra.txt`.

## What the check covers

| Problem | Found by |
| --- | --- |
| A file changed or got damaged | Step 2 |
| A file is missing | Step 2 |
| A file was added | Step 3 |
| A file was renamed | Step 2 reports the old name missing, step 3 shows the new one |
| An empty folder is missing | Neither. The list holds files only |
| Permissions or dates changed | Neither. A hash covers the bytes and nothing else |

## Protect the list

Somebody who can change the backup can also change a list stored beside it, and then everything appears to match. Two ways to prevent that:

- Keep a copy of the list somewhere the backup system cannot write to.
- [Record the hash of the list on a public network](/guides/timestamp-many-files-at-once). You can then show that the list is the one you had on that day, without publishing any file names.

## How often to repeat it

Run step 2 after every copy, before you delete the original. After that, run it on a schedule and before any restore. A copy can go bad on the disk without anyone touching it.
