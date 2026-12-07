---
title: The profile checks a short list
description: The registered agent profile passes on a short list: two non-empty strings, and a few nested shapes. Other fields in the claim stay assertions.
date: 2026-12-07
author: Marc-Aurèle Besner
tags: agent-evidence, verifier
---

`conforms to org.fileonchain.agent/v1` means one function returned no errors. The function is `validateAgentClaims` in `@fileonchain/agent-profile`. It reads the object under `claims["org.fileonchain.agent"]` and checks a short list of shapes. A pass on that list does not establish that the run happened, that a prompt matches a digest, or that an approval was signed.

[Seal an agent run without publishing the prompt](/blog/seal-an-agent-run-without-publishing-the-prompt) is what the namespace is for: digests in the envelope, bytes left with the producer. [A signed claim is still an assertion](/blog/a-signed-claim-is-still-an-assertion) is the rule for every namespace, including this one. This post is the list the registered profile walks, the strings it returns, and the fields it leaves alone.

The reference verifier's entry imports `@fileonchain/agent-profile`, which registers `org.fileonchain.agent/v1`. `fileonchain verify` and the [/verify](/verify) page run this list. A verifier that has not registered the profile skips it, reports the profile unknown, and leaves the claim unchecked.

![A profile card with a green pass pill. Caption: Conforms means the short list passed.](/blog/images/profile-short-list.jpg)

## Two non-empty strings

Two fields are required, and both must be strings whose length is greater than zero.

- `runId`. Missing, `null`, or `""` produces `runId is required`.
- `agentId`. The same test, with `agentId is required`.

The strings are not trimmed. A single space has length 1, so it passes. `model.id`, a tool-call `name`, an approval's `approverId` and `type`, and `policy.id` follow a different test: each is accepted when `typeof` is `"string"`, and `""` is a string.

When both required fields are missing, the errors come back in that order: `runId`, then `agentId`.

A value that is not an object stops before those two lines. `null`, a number, and a string all return a one-element list:

```
agent claims must be an object
```

An array is an object, so `[]` falls through and returns the two required-string errors.

`buildAgentEvidence` joins whatever the function returned with `; ` and throws before it returns an envelope:

```
Invalid agent claims: runId is required
```

`sealAgentRun` returns the envelope from that function, so a run that fails the list does not come back as an envelope. The messages there have no namespace prefix. The verifier adds one. That prefix is the next section.

![A card listing runId and agentId, each with a green non-empty pill. Caption: Two non-empty strings.](/blog/images/profile-two-strings.jpg)

## The line on the report

Step 3 of `verifyEnvelope` is the profile. The walk runs when the envelope's `profile` is `org.fileonchain.agent/v1` and this verifier has registered it. With no `profile` field, this list does not run. A `claims` key of `org.fileonchain.agent` is then reported unknown, the same as any other namespace.

The key missing, or `claims` itself absent, returns one error and does not walk fields:

```
profile org.fileonchain.agent/v1 requires claims["org.fileonchain.agent"]
```

`null` under that key is present, so the walk runs, and the report detail is prefixed:

```
org.fileonchain.agent: agent claims must be an object
```

Every field error is prefixed the same way, `org.fileonchain.agent: `, and the verifier joins them with `; ` into one `profile` line. The group is `claims`. An empty error list is a **pass**, and the detail is:

```
conforms to org.fileonchain.agent/v1
```

The owned namespace does not get its own `claims:` line. A second namespace on the same envelope is still **unknown**.

A **fail** on `profile` makes the report **invalid**, and `ok` is false. The signature checks still run. When the artifact payload still matches and the cryptography passes, `signature[0]` is a **pass**, including over claims the profile rejected. That pass is what sets `attested`. A profile failure does not clear it. With no artifact signature, the unsigned warning is still emitted. A passing profile line does not, by itself, make the report **valid**: `signature[i]:key-status` is unknown whenever the payload matches, and an unsigned envelope carries a warning. Either one yields **valid-with-warnings** when nothing has failed. A draft whose profile check failed is **invalid**. The four statuses are in [What an evidence envelope proves](/blog/what-an-evidence-envelope-proves).

![A report card with profile marked fail and signature zero marked pass. Caption: The signature check still runs.](/blog/images/profile-fail-still-checks.jpg)

## Digests are a format, when the field is set

`model` is optional. Left out, or set to `null`, it adds no error. An object whose `id` is not a string fails:

```
model.id is required when model is present
```

`""` is a string, so `{ "id": "" }` passes this line. `provider`, `version`, and `templateId` are not read.

`configDigest` and `promptDigest` are read only when the field is present. A missing field is skipped. `""`, a short string, 64 characters of uppercase hex, and a `0x` prefix all fail. The pattern is:

```
^[0-9a-f]{64}$
```

The error names the field:

```
model.promptDigest is not 64 lowercase hex chars
```

`model.configDigest` uses the same sentence with its own name. `configDigest` is reported before `promptDigest` when both fail. The checker does not hash a prompt, and it does not require either digest. Sixty-four zeros pass the pattern. The digest is a signed assertion that some bytes had that hash. Comparing it to a prompt is a later step, done by someone who has the bytes.

![Two digest rows, uppercase hex marked fail and 64 lowercase hex marked pass. Caption: The format, not the prompt.](/blog/images/profile-digest-format.jpg)

## Lists of shapes

`toolCalls` and `approvals`, when they are arrays, are walked by index. A missing field and `null` skip the walk. An empty array adds no error.

Each tool call needs `name` to be a string. The error is `toolCalls[0].name is required`, with that entry's index. `inputDigest` and `outputDigest`, when present, use the same 64-lowercase-hex pattern. The error names the index:

```
toolCalls[0].inputDigest is not 64 lowercase hex chars
```

`status`, `at`, `version`, and `traceRef` are not read. A `status` of `maybe` adds no error.

Each approval needs `approverId` and `type` to be strings. A missing `type` is `approvals[0].type is required`. `subjectDigest` is not matched against the hex pattern. `at`, `policyId`, and `signatureIndex` are not read. The profile line does not look up `signatureIndex`, does not require that index to exist, and does not require the signature's purpose to be `approval`. Purpose is bound in the artifact signing payload. [A signature cannot change its context](/blog/a-signature-cannot-change-its-context) is that check, and it has its own line.

A `toolCalls` or `approvals` value that is present and is not an array — a string, a number, or a plain object — is outside the list. The walk calls `forEach`. There is no `profile` line in that case. `fileonchain verify` prints the exception message and exits 2, and it does not print a report:

```
claims.toolCalls?.forEach is not a function
```

An `approvals` value of the same kind names `claims.approvals?.forEach` in that message.

## What the list leaves alone

`policy`, when present and not `null`, needs `id` to be a string:

```
policy.id is required when policy is present
```

`digest`, `result`, `version`, and `uri` are not read. A policy digest that is not hex still conforms. That differs from `model.promptDigest` and the tool-call digests, which are format-checked when they are set.

The profile's documented vocabulary for `status` is `completed`, `failed`, `cancelled`, or `running`. `validateAgentClaims` does not compare the value to those four words. `flying` conforms, and the profile line passes.

![A claims card whose status is flying, with the profile line passing. Caption: The word is not compared.](/blog/images/profile-status-passes.jpg)

`startedAt` and `completedAt` are not matched against the timestamp pattern that rejects a bad `createdAt`. `sessionId`, `parentRunId`, `organizationId`, and `environment` are not read. Extra keys are kept. `traceRefs` is not walked: a missing `system`, a digest that is not hex, and an entry that is not an object add no error from this function.

Those fields still sit in the claims object. An artifact signature made over the claims covers them. The signature establishes that this key asserted them. The profile line establishes that the short list passed. A signed claim remains an assertion.

## The order, when several fail

One call collects every error it can, in this order: `runId`, `agentId`, `model.id`, `model.configDigest`, `model.promptDigest`, then each tool call's `name`, `inputDigest`, and `outputDigest`, then each approval's `approverId` and `type`, then `policy.id`. Two missing strings, once the verifier prefixes and joins them, are this detail:

```
org.fileonchain.agent: runId is required; org.fileonchain.agent: agentId is required
```

That whole string is one `profile` line.

A claim that passes is smaller than the vocabulary:

```json
{
  "runId": "run_42",
  "agentId": "agent_reporter"
}
```

`status`, a model, tool calls, an approval, and a policy can sit beside those two strings. They are checked only where the list above says so. The rest is carried in the claim, covered when someone signs the claims, and left as an assertion.
