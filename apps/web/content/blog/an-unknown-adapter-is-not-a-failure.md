---
title: An unknown adapter is not a failure
description: A well-formed adapter id the verifier has not registered is reported unknown. The receipt stays in the envelope. That line does not make the report invalid.
date: 2026-12-03
author: Marc-Aurèle Besner
tags: protocol, verifier
---

A receipt names its format with an adapter id. The reference verifier checks that receipt when it has registered the id. A well-formed id it has not registered is **unknown**. The receipt stays in the envelope.

[A settlement receipt names a transaction](/blog/a-settlement-receipt-names-a-transaction) is the shell those receipts share, and what the built-in settlement adapters report. [The bytes can stay where they are](/blog/the-bytes-can-stay-where-they-are) is the storage payload. [An inclusion receipt carries one leaf's path](/blog/an-inclusion-receipt-carries-one-leafs-path) is the inclusion payload. This post is the id: the shape the schema accepts, the number on the check line, and the line written when no adapter is registered.

## The id is a name and a major version

Every receipt carries `type`, `adapter`, and `payload`. `system` is required on a settlement receipt and optional on the others. `adapter` names the payload format and its major version. The schema check in `validateEnvelope` is this pattern:

```
^[a-z0-9][a-z0-9-]*(/v\d+)$
```

`fileonchain-storage/v1` matches. `acme-notary/v9` matches. `fileonchain-storage/v2` matches. A dotted name does not. Uppercase letters do not. An id with no version suffix does not. The schema error names the array and the index inside that array:

```
receipts.settlement[0].adapter must look like "name/v1"
```

`verifyEnvelope` records `schema` as **fail** and returns. The report is **invalid**. No receipt line is emitted, and the report carries no summary. Several schema problems are joined with `; ` on that one line.

A claim key is a different pattern. [A signed claim is still an assertion](/blog/a-signed-claim-is-still-an-assertion) requires reverse-DNS: at least two labels, separated by dots, and no slash. An adapter id has no dots, and it ends in `/v` plus digits. `org.example` is a legal claim key. `org.example/v1` fails the adapter pattern because of the dot.

![Two rows on an Adapter id card. fileonchain-storage/v1 with a green accepted pill, and org.example/v1 with a red rejected pill. Caption: A name and a version.](/blog/images/adapter-name-and-version.jpg)

The payload belongs to the adapter. The schema checks that `payload` is an object and does not read the fields inside it. A settlement receipt must also carry `system` as a string, and the schema does not parse that string, so `eip155:11155111` and `acme:main` are the same kind of value here. `type` has to equal the array the object sits in. An object in `receipts.storage` whose `type` is `settlement` fails with:

```
receipts.storage[0].type must be "storage"
```

The three arrays are required. A missing `receipts` object fails with `receipts missing (use empty arrays)`. An envelope whose three arrays are empty is structurally valid, and it produces no receipt lines.

## One list, three arrays

The envelope stores the receipts in `storage`, then `settlement`, then `inclusion`. `verifyEnvelope` walks them as one list, in that order. The number in a check name is the position in that list, not the position inside the array.

One storage receipt, one settlement receipt, and one inclusion receipt produce these summary names:

```
storage[0]:fileonchain-storage/v1
settlement[1]:fileonchain-evm-anchor/v1
inclusion[2]:fileonchain-merkle/v1
```

`settlement[1]` is the first settlement receipt, because the storage receipt occupies index 0. A schema error for that same object would say `receipts.settlement[0]`. The summary uses the flat names, in the same order. Each summary line is the prefix of every check the verifier emitted for that receipt.

![A Check names card with three rows: storage at index 0, settlement at index 1, and inclusion at index 2. Caption: One list. Three arrays.](/blog/images/adapter-one-list.jpg)

Two settlement receipts and no storage receipt are `settlement[0]` and `settlement[1]`. The flat index starts at zero either way. It restarts only at the beginning of the list.

## A missing registration is one unknown line

`getAdapter` looks the id up in the registry. When the id is absent, the verifier writes one check and continues. The name is the summary name. There is no `:offline` suffix and no `:online` suffix.

```json
{
  "type": "settlement",
  "adapter": "acme-notary/v9",
  "system": "acme:main",
  "payload": { "txHash": "0x1234" }
}
```

Placed after one storage receipt, that object is checked as:

```
settlement[1]:acme-notary/v9
```

The status is **unknown**. The detail is this sentence, with the id filled in:

```
no registered adapter for "acme-notary/v9" — receipt preserved but not checked
```

The group follows `type`: `storage-receipts`, `settlement-receipts`, or `inclusion-receipts`. The payload is not interpreted. Requesting online checks does not add a second line, because the verifier moves on before either online branch. An inclusion receipt in this state never reaches the cross-bind that can rewrite a passing proof. That step only sees receipts whose offline check ran. [An inclusion receipt carries one leaf's path](/blog/an-inclusion-receipt-carries-one-leafs-path) is the rewrite.

![A Receipt card with the row acme-notary/v9 and an amber unknown pill, and the line preserved, not checked. Caption: Unknown is a result.](/blog/images/adapter-unknown-kept.jpg)

The summary line is still written. `adapterKnown` is false. The line copies a field when the value has the type the reference summary expects:

- `system`, from the receipt's own field, or else from `payload.chainId` when the receipt omitted `system`
- `txHash`, `timestamp`, `uri`, and `root`, when each is a non-empty string
- `blockNumber`, when it is a finite number

Any other payload key stays in the document and is left off the line. The receipt above contributes `system` `acme:main` and `txHash` `0x1234`. The report is not **invalid** for this line.

A new major version is a new id. The [Evidence Protocol](/protocol) versions adapters inside the identifier, and a verifier treats an unknown version the way it treats any other unregistered id. `fileonchain-storage/v2` is well-formed. It is not the registered adapter `fileonchain-storage/v1`. It takes the unknown line. `registerAdapter` is how an implementation adds an id. The string in the registry and the string in the envelope are the same string, version included.

## A registered id grows a suffix

A registered adapter runs `checkOffline` when it defines one. That check's name adds `:offline`:

```
storage[0]:fileonchain-storage/v1:offline
```

The summary name stays without the suffix. An adapter that also defines `checkOnline` gets an `:online` line. Offline is the default on [/verify](/verify) and on `fileonchain verify`, and that line is **skipped**:

```
offline mode — online confirmation not requested
```

With `--online`, an adapter that defines no online check is **unknown**, and the detail is `adapter defines no online check`. The storage adapters and `fileonchain-merkle/v1` define no online check, so offline they emit no `:online` line, and with `--online` they emit that unknown line. The settlement adapters define an online check, so offline they emit the skipped line. What those checks are allowed to say is the settlement post: offline, a transaction hash is a pointer, and the status of that line is unknown when the hash is present.

![Two cards. Registered shows a row ending in :offline with a green pass pill. Unregistered shows acme-notary/v9 with an amber unknown pill and no suffix. Caption: A suffix means a check ran.](/blog/images/adapter-suffix-means-a-check.jpg)

The registry key is the adapter id alone. `type` chooses the group and does not choose the adapter. A storage receipt whose `adapter` is `fileonchain-evm-anchor/v1` still runs that adapter's offline check, and the line is filed under `storage-receipts`.

A registered id can still fail its own check. A storage payload with no recognized mode fails with `storage payload has no recognized mode`. A settlement payload with no `txHash` fails with `settlement payload has no txHash`. Those failures make the report **invalid**. The unknown line is the other case: the id was well-formed, and this verifier has no checks for it.

The reference verifier registers these ids. `fileonchain-merkle/v1` comes from the protocol package. The other six are registered by `@fileonchain/verify`, which is what [/verify](/verify), the CLI, and `verifyEvidenceJson` load:

```
fileonchain-merkle/v1
fileonchain-evm-anchor/v1
fileonchain-anchor/v1
fileonchain-storage/v1
fileonchain-storage-legacy/v1
fileonchain-anchor-legacy/v1
fileonchain-merkle-legacy/v1
```

A receipt on any other id, including a later major version of one of these, is the single unknown line.

## Where that line leaves the report

Any **fail** makes the report **invalid**, and a schema failure returns before this step. A draft has no `envelope` member. That sets the incomplete flag, so with nothing failed the report is **incomplete**, and the unknown line is still in the checks. Otherwise a warning or an unknown yields **valid-with-warnings**. [What an evidence envelope proves](/blog/what-an-evidence-envelope-proves) is the order of those four statuses.

`ok` is true when the status is anything other than invalid. `attested` is separate. It is true only when a check in the `artifact-signatures` group or the `envelope-signatures` group passed. The unsigned warning sits in the first group and does not pass, so it does not count. The digest line sits in the `envelope` group, so a passing digest by itself does not count either. An unknown adapter does not attest, and it does not remove an attestation that did pass.

The unknown line says this verifier did not check that receipt. It does not say the payload is false, and it does not say the rest of the envelope was skipped. The schema, the subject digest, and the signatures still run.

## Check one on your own machine

[/verify](/verify) takes the envelope and asks for no account and no wallet. The same verifier is the CLI. Offline is the default.

```sh
fileonchain verify envelope.evidence.json --json
```

On an id this verifier has not registered, find one check whose name is the receipt type, the flat index, and the adapter id, with no `:offline` suffix. The status is `unknown`, and the detail is the sentence above. `summary.receipts` carries the same name, with `adapterKnown` set to false. On `fileonchain-storage/v1`, the check name ends in `:offline`. A first settlement receipt that follows one storage receipt is `settlement[1]`.
