---
title: FileOnChain vs AI observability tools
seo: Agent Evidence vs AI Observability Tools
description: LangSmith and Langfuse help you debug and monitor AI agents. FileOnChain seals a record of one run that outsiders can check. Why teams use both.
answer: Observability tools such as LangSmith and Langfuse help your own team see what an agent did and improve it. FileOnChain seals a record of a run so that someone outside your team can check it was not changed. Keep your tracing tool for daily work, and seal the runs you may have to show to others.
related: /agent-evidence, /blog/seal-an-agent-run-without-publishing-the-prompt, /glossary/claim, /guides/verify-an-evidence-package-offline
updated: 2026-12-23
---

## Side by side

| | Observability platform | FileOnChain agent evidence |
| --- | --- | --- |
| Main reader | Your engineers | A customer, auditor, or partner |
| Question answered | What happened, and why is it slow, costly, or wrong? | Is this the record that was sealed, and which key signed it? |
| Contents | Prompts, responses, tool calls, latency, tokens, scores | Hashes, signed claims, approvals, and receipts |
| Coverage | Usually every run, or a sample | The runs you choose to seal |
| Where it lives | The platform's database | A JSON file you can hand over |
| Detects later edits | Depends on the platform's own controls | Yes, when the envelope is signed |
| Checked by | People with access to the platform | Anyone, with the open verifier |
| Search, dashboards, alerts | Yes | No |

Platform details come from the [LangSmith](https://docs.langchain.com/langsmith/observability) and [Langfuse](https://langfuse.com/docs/observability/overview) documentation, read in December 2026.

## Why a trace is not evidence for outsiders

A trace is stored in a system your team controls. That is fine for debugging. A customer in a dispute has to trust that nobody edited it, and they usually cannot log in to look.

A sealed run works differently. The [Agent Evidence Profile](/agent-evidence) records the run id, the agent, the model, tool calls, and approvals as [claims](/glossary/claim), and signatures cover them. Sensitive parts such as prompts can go in as hashes, so you can reveal them later only if you need to.

Signed claims are still statements by whoever signed them. The evidence shows the record was not altered after signing. It does not show the agent behaved well or that the record was complete.

## Which runs to seal

- Runs that moved money, changed production data, or sent something to a customer.
- Runs where a person approved a step.
- Runs behind a report or decision that others will rely on.

Routine runs can stay in your tracing tool.

## How they fit together

1. Trace as you do now.
2. When a run matters, hash the exported trace and list it as a trace reference in the claims.
3. Sign and seal with `sealAgentRun` from the [SDK](/docs).
4. Keep the trace. The envelope holds its hash, so an auditor can check your export against it.

Direct import from OpenTelemetry, Langfuse, and LangSmith is planned and not built yet. The [integrations page](/integrations) has the current status.
