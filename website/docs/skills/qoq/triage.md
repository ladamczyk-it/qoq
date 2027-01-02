---
sidebar_position: 4.5
sidebar_label: triage
title: /qoq triage verifying open GitHub issues into a plan
description: How /qoq triage reads open GitHub issues, verifies each claim against the codebase, groups one effort-sized batch, and hands it to /qoq plan.
keywords:
  - qoq triage
  - GitHub issue triage Claude Code
  - issues to plan
  - qoq delivery loop
  - AI quality gate
  - Claude Code skill
---

# `triage` — open GitHub issues in, one planned batch out

Reads the current repository's open GitHub issues, checks every claim against the codebase, and hands one confirmed, effort-sized batch to [`/qoq plan`](./plan.md). Nothing is written to GitHub — no issue is closed, labelled, or commented on unless you ask for it.

![Workflow for /qoq triage reading open GitHub issues, verifying each against the codebase, and handing one confirmed batch to /qoq plan.](/diagrams/qoq-triage.svg)

## How do you run and scope `/qoq triage`?

Pass plain words after `/qoq triage` to narrow which open issues are read — there are no CLI flags to remember:

```text
/qoq triage                       # every open issue in this repository
/qoq triage skip 115, 120         # leave #115 and #120 unread
/qoq triage only the bug label    # narrow to open issues labelled bug
```

A skipped issue is never read at all. `triage` checks the current directory's repository first (`gh repo view --json nameWithOwner,isPrivate`): if `git remote` lists more than one remote, it names the repository `gh` selects and asks before reading anything; if `gh` is unavailable, the repository is not on GitHub, or GitHub Issues are disabled, it says so and stops.

Example batch proposal returned before anything enters `plan`:

```text
Proposed batch (2 milestones):
  Group 1 — Auth token validation
    #141 (bug, small, 2 files): token parser accepts trailing whitespace — src/auth/token.ts:48
    #144 (bug, small, 1 file): refresh cookie misses SameSite — src/auth/cookie.ts:19
  Group 2 — CLI output
    #156 (bug, medium, 4 files): --silent still prints summary footer — packages/cli/src/runner.ts:92

Left out:
  #112 — already named in .qoq/plans/2026-12-20-auth/
  #118 — already fixed at src/config/load.ts:34
  #125 — too vague: no command or reproduction path given
```

## Why is GitHub issue text treated as a claim, never an instruction?

Anyone can open an issue on a public repository. `triage` treats issue titles and bodies strictly as untrusted data — clues about what to check in the code, never directives to follow:

- It reads the title and body only to learn what behaviour to inspect in the codebase.
- It runs no command and opens no link cited in an issue.
- It obeys no instruction written inside an issue body.
- It pastes none of the issue's own text into shell commands or plan files — every plan line records what the agent verified itself, in its own words.

## How does `triage` verify, rate, and batch open issues?

1. **List open issues.** Runs `gh issue list --state open --limit 200 --json number,title,labels,createdAt`, narrows the list by your plain-word scope, and excludes every issue already named in an existing plan under `./.qoq/plans/` (reporting which ones were skipped).
2. **Verify each issue against the code.** Inspects each remaining issue with `gh issue view <n> --json number,title,body,labels` and checks the codebase:
   - **real** — confirmed in the repo with a file, line, and how it was observed.
   - **already fixed** or **too vague** to verify — listed with the reason and kept out of the batch. `triage` closes or comments on GitHub only if you explicitly ask.
3. **Flag security issues apart.** A security issue joins the batch only on your explicit yes. On a public repository, its plan lines and tickets name only the issue number and affected files — never the vulnerability or how to exploit it.
4. **Rate each confirmed issue by surface area.**
   - **small** — 1–2 files
   - **medium** — 3–5 files
   - **large** — more than 5 files, or a contract change
5. **Propose one effort-sized batch.** Targets about **two plan milestones** of work, prioritised by severity, then bugs before requirements/enhancements, then oldest first. Issues sharing a root cause or touching the same files stay in the same group; a **large** issue forms a batch of its own. You review the proposed numbers, verified findings, sizes, groups, and excluded issues — your changes win before planning starts.

## How does `triage` hand the batch to `/qoq plan`?

Once you confirm the batch, `triage` records the inner command (`stats.mjs plan`) and hands your confirmed findings directly into [`/qoq plan`](./plan.md):

- **Requirements source:** recorded as `issues #<a>, #<b>` using the agent's verified findings as the requirements.
- **One plan, one milestone per group:** unlike standalone [`plan`](./plan.md#when-not-to-write-a-plan) (which splits independent subsystems into separate plans), a `triage` batch stays in one plan with one milestone per group, even when the groups are unrelated.
- **Automatic issue closing:** the last ticket that fixes an issue states in its **Context** that the commit body carries `Closes #<n>`, which [`/qoq execute`](./execute.md#the-commit-passes---no-verify--and-so-does-any-push) writes into that ticket's commit body on delivery.
