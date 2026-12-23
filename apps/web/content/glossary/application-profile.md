---
title: Application profile
seo: What Is an Application Profile?
aliases: evidence profile
description: An application profile sets which claims an evidence envelope must carry for one use, such as AI agent runs, and how a verifier checks them.
answer: An application profile is a named set of rules for one kind of evidence. It says which claims an envelope has to carry and how to check them. The first official one covers AI agent runs.
related: /agent-evidence, /blog/the-profile-checks-a-short-list, /glossary/claim, /protocol
updated: 2026-12-23
---

## Why profiles exist

The core protocol knows nothing about agents, releases, or legal files. It only knows subjects, claims, signatures, and receipts. A profile adds meaning for one field without changing the format, so one verifier can still read every envelope.

## The Agent Evidence Profile

Its id is `org.fileonchain.agent/v1`. A run id and an agent id are required. Models, tool calls, approvals, and policies are optional. See [agent evidence](/agent-evidence) for what each one records.

## What happens with an unfamiliar profile

A verifier without the profile reports it as `unknown` and checks everything else as usual. The profile id is also part of what an [artifact signature](/glossary/artifact-signature) covers, so nobody can relabel an envelope afterwards without breaking the signature.
