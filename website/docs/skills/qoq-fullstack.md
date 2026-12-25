---
sidebar_position: 2
sidebar_label: qoq-fullstack
title: qoq-fullstack multi-repo Claude Code delivery skill
description: 'How qoq-fullstack delivers one feature across multiple repos: a business-only BRD, per-repo qoq plans, parallel guarded execution, and stacked PRs.'
keywords:
  - qoq-fullstack
  - multi-repo feature delivery
  - Claude Code skill
  - AI quality gate
  - parallel AI agents
  - qoq-agent-skills
  - stacked pull requests
---

# qoq-fullstack — one feature delivered across multiple repos

A second Claude Code plugin in the `qoq-agent-skills` marketplace, new in v7.1.0. It coordinates **one feature across several repos** — an API and a UI, two APIs and a front end, any set of [qoq](./qoq/index.md)-based JavaScript/TypeScript repos in one parent folder. Installing it via the **Claude Code plugin marketplace is preferred** because it should install `qoq` along with qoq's own dependencies ([`mattpocock-skills`](https://github.com/mattpocock/skills) from `claude-plugins-official` and [`ponytail`](https://github.com/DietrichGebert/ponytail)) automatically by default — so add the same marketplaces `qoq` needs first:

```text
/plugin marketplace add ladamczyk-it/qoq
/plugin install qoq-fullstack@qoq-agent-skills
```

If you install skills manually with [`npx skills`](https://github.com/vercel-labs/skills) instead of the plugin marketplace, dependencies aren't resolved automatically, so install `qoq`, `mattpocock/skills` and `ponytail` alongside `qoq-fullstack`:

```bash
npx skills add ladamczyk-it/qoq
npx skills add mattpocock/skills
npx skills add DietrichGebert/ponytail
```

This thread is the **chief of staff**. It owns a business-level master plan (the BRD), starts one background Claude session per repo, relays their questions to you, and unblocks work across repos. It never writes code, never plans a repo, and never decides anything technical — a technical decision made here would bind a repo whose conventions this thread hasn't read. Each repo session runs the ordinary `qoq plan` and `qoq execute` on its own code.

| Invocation                           | Does                                                 |
| ------------------------------------ | ---------------------------------------------------- |
| `/qoq-fullstack plan <requirements>` | business grilling → BRD → one plan per repo, relayed |
| `/qoq-fullstack execute <slug>`      | every repo's plan in parallel, gated per master      |
| `/qoq-fullstack status [<slug>]`     | read-only; one script call, so it needs no model     |

## The files are the state

The parent folder holds the repos plus the chief of staff's own files:

```text
<project>/
  feature.json                      # the repos — written once, reused by every feature
  .qoq/feature/<slug>/brd.md        # one per feature: the master plan
  contracts/<name>.md               # written by the providing repo's session
  <repo>/  <repo>/  …               # independent git repos, each with its own .qoq/plans/
```

`feature.json` lists every repo (`name`, `path`, `role`, optional `after`), the named `integration` checks (each an `npm run <script>` in one repo) and the `permissionMode` and `model` repo sessions start in. `model` is chosen by you, once, because N repos run N sessions at the same time; `opus` is the recommendation. A `feature.json` written before the field existed has none, so the chief of staff asks once and writes your answer in before launching. Every sub-command starts by running `qoq`'s `scripts/feature-status.mjs`, and again after every message. It acts only on what the script returns, because a repo session writes its plan file before it sends a message — if a message and the file disagree, the file wins.

## `plan`

1. **Business grilling — business only.** Actors, what they can do, what they observe, where a milestone ends. A technology question is never asked: it is parked verbatim in the BRD, and the repo it lands in asks it against code this thread has never read.
2. **The BRD.** `.qoq/feature/<slug>/brd.md` holds every requirement as a Given/When/Then scenario tagged with its master milestone, the master milestones with their **Depends on** and **Integration** check, and the parked questions. It is approved before any repo plans.
3. **A plan per repo**, in `after` order; repos with no `after` start together. Each repo decides from its own code whether anything lands in it — if not, it answers `no changes needed` and gets no plan and no session in `execute`. Approvals and "no changes needed" reach you through the relay: a repo can't approve its own plan.
4. **Schedule.** Repos run in parallel, so the order inside each decides how long the others wait. `scripts/schedule.mjs` simulates the run and reorders independent milestones so the piece another repo needs goes first. A hard dependency never moves, and no question is asked.
5. **Coverage.** Every master milestone needs at least one repo milestone serving it; a gap is raised with you.

The repo side of this protocol — the `Feature` header, the **Serves** column, `<repo>:M<N>` dependencies and contracts — is described under [`plan`](./qoq/plan.md#a-repos-share-of-a-feature).

## `execute`

A loop over the status script: wake every repo whose `next.runnable` is true with `/qoq execute <planDir> --base <branch>` (passing the start branch its `feature/<slug>` was created from, or its default), and run each master milestone's integration checks once every repo's working tree is clean. A pass is the only thing that marks the master milestone `delivered` and unblocks the next. A failure goes to you verbatim, and the fix goes back to a repo as a `qoq replan`. When a repo escalates, only the repos waiting on its milestone are stuck. When every master milestone is delivered, the feature is `complete`, and the chief of staff prints one line per repo with its branch and **Gate evidence**, followed by every repo's pull requests in merge order.

## How do stacked pull requests work across repos?

Each repo's [`/qoq execute`](./qoq/execute.md#how-do-stacked-pull-requests-work-during-execute) opens its own stacked pull requests — the chief of staff opens none, and only coordinates setup and final merge ordering:

- **Early cuts for cross-repo dependencies.** GitHub stacks do not span repositories, so when another repo depends on a `**Releasable:** yes` milestone here, `pr-slice.mjs` cuts a PR for it immediately regardless of `prLines`. That gives the waiting repo's PR a real URL to link (`Blocked by <url> — merge that first`), and `qoq-pr-manager` appends `Unblocks <dependent PR url>` to the blocking PR.
- **Unblocking happens on delivery, not merge.** A dependent repo wakes as soon as the milestone it waits on is delivered on the provider's branch — review stays asynchronous while implementation continues.
- **Single `gh` setup prompt.** If a repo's `preflight` needs `gh` ≥ 2.90.0, `gh-stack` ≥ 0.3.0, or `gh auth login`, the chief of staff asks you once for the whole run.
- **Ordered merge summary at completion.** Once every master milestone is delivered, the chief of staff reads each milestone's `**PR:**` lines and lists the pull requests in the order to merge them (blocking repo before blocked repo):

```text
/qoq-fullstack execute auth-refresh
```

```text
api (feature/auth-refresh) — M1 refactor clean, 148 passed / 0 failed
web (feature/auth-refresh) — M1 refactor clean, 92 passed / 0 failed

Merge order:
1. https://github.com/acme/api/pull/41 (blocks web:M1)
2. https://github.com/acme/web/pull/18 (blocked by acme/api#41)
```

## Repo sessions

- One session per repo named `<project>-<repo>`, started with `claude --bg --model <model>` (`feature.json`'s `model`) in the repo's own folder, so it loads that repo's `CLAUDE.md`, `qoq.config`, `.claude/rules/` and agents.
- Every question a repo would ask goes to the chief of staff, and from there to you verbatim. Nothing technical is answered by the chief of staff.
- Each repo works on `feature/<slug>` in its own checkout — commits, pushes, and pull requests from that branch are part of the approved plan; no worktrees, and never switching branches except as `qoq execute`'s stacked PRs require.

Setup, once per repo, needs your say-so: `crossSessionInbound: "accept"` and `worktree.bgIsolation: "none"` in the repo's `.claude/settings.local.json`; Claude Code 2.1.236 or later; a trusted workspace; and each repo on `feature/<slug>` with a clean tree. Unless you already named the start branch, the chief of staff asks once for all repos which branch to create `feature/<slug>` from (suggesting each repo's default, with per-repo exceptions and any uncommitted changes covered in the same question).
