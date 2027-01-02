---
title: How to verify an evidence package without trusting the sender
seo: Verify an Evidence Package Offline
description: Check an evidence.json file in the browser or with the open-source CLI. No account, no wallet, and no call to FileOnChain. Includes real verifier output.
answer: Load the evidence file and the original file into the open verifier, in your browser or on the command line. It recomputes every hash and checks every signature on your machine, then prints one line per check. You do not need an account, and nothing is sent to FileOnChain.
updated: 2026-12-23
related: /guides/read-a-verification-report, /glossary/evidence-envelope, /blog/what-an-evidence-envelope-proves, /verify
---

## In the browser

1. Open the [verifier](/verify).
2. Paste the JSON or drop the `evidence.json` file.
3. Add the original file it describes. Without it, the verifier checks the document but cannot say whether your copy of the file matches.
4. Read the report line by line. The [report guide](/guides/read-a-verification-report) explains each one.

If the evidence is published at a public address, a link does the first two steps for you: `https://fileonchain.org/verify?url=<address of the evidence.json>`.

## On the command line

Use this for scripts, for air-gapped machines, or when you would rather read the code that does the checking. You need Node.js 22.18 or newer. Install the verifier once while you are online; after that it checks evidence without a connection.

```sh
npm install -g @fileonchain/verify

fileonchain verify evidence.json --artifact report.pdf
```

The source is in [`packages/verify`](https://github.com/FileOnchain/fileonchain-org/tree/main/packages/verify).

| Flag | Effect |
| --- | --- |
| `--artifact <file>` | Hashes the original file and compares it with the evidence |
| `--online` | Also asks public endpoints to confirm settlement receipts |
| `--json` | Prints the full report as JSON |

The exit code is `0` when nothing failed, `1` when the result is `invalid`, and `2` for a usage or file error. A result of `incomplete` or `valid-with-warnings` also exits `0`, so a script that needs more should read `status` from the `--json` output.

## What the output looks like

This is a hash-only, unsigned envelope checked against the right file:

```text
[schema]
  ✓ schema                             pass     evidence envelope v1

[subject]
  ✓ subject-sha256                     pass     sha256 cf3315e1… matches

[artifact-signatures]
  ! artifact-signatures                warning  envelope is unsigned

[envelope]
  ! envelope-digest                    warning  digest 2f8c074b… is self-consistent but unsigned

[envelope-signatures]
  ? envelope-signatures                unknown  no envelope signatures

result: VALID-WITH-WARNINGS
attested: no
```

Swap in a different file and the subject line fails, and so does the whole report:

```text
[subject]
  ✗ subject-sha256                     fail     bytes hash to d121be31…, envelope says cf3315e1…
  ✗ subject-size                       fail     bytes are 8 long, envelope says 41

result: INVALID
```

Digests and messages are shortened here. The repository ships the same test envelopes under `packages/protocol/fixtures`, so you can reproduce both runs.

## What offline checking cannot settle

- **Whether the transaction exists.** Offline, a settlement receipt is reported as `unknown`. Add `--online`, or open the explorer link in the report. The online check decodes anchors on EVM networks only, for now.
- **Who holds a key.** A valid signature shows that a key signed. Ask the signer to publish their key somewhere you already trust.
- **Whether a key was revoked.** The report says `unknown` unless the signer declared where to check.
- **Whether the claims are true.** Signed claims are statements by the signer.
