---
title: FileOnChain vs OpenTimestamps
seo: FileOnChain vs OpenTimestamps
description: OpenTimestamps gives a free Bitcoin timestamp for a file. FileOnChain adds signatures, claims, and receipts from several networks. When to use each.
answer: Use OpenTimestamps when you need one thing: a free proof that a file existed by a certain Bitcoin block. Use FileOnChain when the evidence also has to say who signed the file, what they claim about it, and which systems recorded it, in one document that verifies locally.
related: /guides/prove-a-file-existed-on-a-date, /compare/fileonchain-vs-rfc-3161-timestamping, /glossary/settlement-receipt, /integrations
updated: 2026-12-23
---

## Side by side

| | OpenTimestamps | FileOnChain |
| --- | --- | --- |
| What it proves | The data existed before a point in time | Existence and time, plus integrity, signing keys, and signed claims |
| Where the time comes from | The Bitcoin blockchain | The network you pick. Autonomys and Solana mainnets are open today |
| Cost to create | Free through public calendar servers | The network's transaction fee, or account credits |
| Waiting time | A few hours for Bitcoin confirmation | One transaction on the chosen network |
| Proof file | `.ots`, a binary proof for one file | `evidence.json`, readable JSON |
| Signatures inside the proof | No | Artifact and envelope signatures, reported separately |
| Checking the time | The command-line client needs a local Bitcoin Core node. The website has a browser verifier | Read the transaction in an explorer. The verifier decodes EVM anchors itself with `--online` |
| Track record | In use for many years, with a stable format | A young project. The first npm release was in January 2027 |

OpenTimestamps details come from its [client README](https://github.com/opentimestamps/opentimestamps-client) and [website](https://opentimestamps.org/), read in December 2026.

## Choose OpenTimestamps if

- You want the timestamp to rest on Bitcoin.
- You have many files and no budget. Calendar servers combine requests, so nobody pays per file.
- Time is the only question anyone will ask.
- You sign Git commits with PGP and want to timestamp them. The client supports that directly.

## Choose FileOnChain if

- Someone will ask who approved the file as well as when it existed.
- You are recording an [AI agent run](/agent-evidence), with its model, tool calls, and approvals.
- You want receipts from more than one network, so the evidence does not rest on one system.
- The people checking it will use a web page. The [verifier](/verify) prints one line per check.

## Use both

Nothing stops you from running `ots stamp evidence.json` on a finished evidence file. You then have a Bitcoin timestamp over the whole document, signatures included. Keep the `.ots` file beside it. The FileOnChain verifier does not read `.ots` files, so check that proof with the OpenTimestamps client.

## What neither one proves

Both show that bytes existed by a certain time. Neither shows when a file was first made, that its author is who they say, or that its content is true.
