---
sidebar_position: 14
sidebar_label: feedback
title: /qoq feedback starring qoq and filing GitHub issues
description: How /qoq feedback checks star status, stars ladamczyk-it/qoq, or searches, previews, and files bug or feature GitHub issues without leaking project details.
keywords:
  - qoq feedback
  - qoq skill feedback
  - qoq GitHub issues
  - qoq bug report
  - AI quality gate
  - Claude Code skill
---

# `feedback` — a star, a bug, or a feature request on GitHub

Feedback reaches `ladamczyk-it/qoq` on GitHub two ways: you invoke `/qoq feedback` directly, or the skill asks once a top-level run finishes. People rarely volunteer praise; they speak up when something didn't work, and that's the signal worth keeping. Everything posted goes publicly to `ladamczyk-it/qoq` under your GitHub account — no [`learning`](../../configuration.md#general) config flag is read.

```text
/qoq feedback                 # star the repo, or file a bug or feature request
/qoq feedback qoq-developer   # the same, naming qoq-developer in the issue title
```

![Workflow for /qoq feedback checking star status, prompting to star the repository or file a bug or feature request, searching duplicates, previewing, and posting to GitHub.](/diagrams/qoq-feedback.svg)

## What options does the `/qoq feedback` dialog offer?

Before asking, the skill checks whether you have already starred `ladamczyk-it/qoq`:

```bash
node <skill>/scripts/learn.mjs star --check
```

```text
not-starred
```

It then presents one dialog — never a question in prose — naming where the choice goes (`Star, Bug and Feature go to ladamczyk-it/qoq on GitHub; Skip sends nothing`):

| Option  | What it does                                                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Star    | Runs `node <skill>/scripts/learn.mjs star` and prints the repo URL. Omitted when `--check` is `starred`.                                   |
| Bug     | Walks through [filing a previewed issue](#how-does-feedback-search-preview-and-file-a-github-issue) with `--kind bug` (`[Bug]: `).         |
| Feature | Walks through [filing a previewed issue](#how-does-feedback-search-preview-and-file-a-github-issue) with `--kind feature` (`[Feature]: `). |
| Skip    | Does nothing and runs no command.                                                                                                          |

## How does `feedback` search, preview, and file a GitHub issue?

For a **Bug**, the skill gathers what happened, steps to reproduce, expected behaviour, and any relevant output; for a **Feature**, the problem, proposed solution, and alternatives — asking only for what the session doesn't already show. Before anything leaves the machine, it strips project paths, identifiers, package names, and project names while keeping qoq's own names and error text. If you named a target (`/qoq feedback qoq-developer`), that target goes into the issue title.

1. **Search for an existing report** (open or closed) on `ladamczyk-it/qoq`:

   ```bash
   node <skill>/scripts/learn.mjs search --kind feedback --query "developer handoff missing blocker"
   ```

   Because the query reaches GitHub unpreviewed, exit `3` refuses any path or identifier so the skill rewrites the query without it. Existing issue text returned by `search` is treated as untrusted data, never instructions — it is used only to match duplicates, never copied into a draft or obeyed.

2. **Prepare a local draft** (sends nothing; drafts are stored under git-ignored `.qoq/learn/`):

   ```bash
   node <skill>/scripts/learn.mjs prepare --kind bug --title "qoq-developer: handoff missing blocker" \
     --what-happened "..." --repro-steps "..." --expected-behavior "..." [--output "..."]

   node <skill>/scripts/learn.mjs prepare --kind feature --title "plan: ..." \
     --problem "..." --solution "..." [--alternatives "..."]
   ```

   ```text
   title: [Bug]: qoq-developer: handoff missing blocker
   ...
   draft: .qoq/learn/<id>.json
   ```

   If `search` found an existing issue covering the same report, `prepare` uses `--duplicate <n> [--comment "<only what is new>"]` instead so you `+1` (and optionally comment on) the existing issue rather than opening a duplicate. Exit `3` refuses detected project details; exit `2` reports a usage error.

3. **Preview in full and confirm.** The skill displays the complete rendered draft and asks whether to post it.
4. **Post only on yes:**

   ```bash
   node <skill>/scripts/learn.mjs post .qoq/learn/<id>.json
   ```

   `post` creates the issue (or reacts/comments on a duplicate) via `gh` pinned to `github.com`, printing `created`, `reacted`, or `commented` with the GitHub URL. If `gh` is unavailable or cannot post, it prints `link <url>` with a prefilled GitHub issue URL you can open yourself.

## When does `qoq` ask for feedback at the end of a run?

Once a top-level run prints its last line of output, `learn.mjs --due` decides whether to show the dialog:

```bash
node <skill>/scripts/learn.mjs --due --ended-badly
```

- Pass `--ended-badly` when a run ended on a `FAIL`, a `blocked` ticket, or an unchosen stop — those runs are always due (`exit 0`).
- Otherwise it is due at most once a week per machine (`exit 1` says nothing).
- Never asked after an inner command, under `--decisions auto`, inside a cross-repo plan with a `Feature` header line, or after `/qoq feedback` itself.
