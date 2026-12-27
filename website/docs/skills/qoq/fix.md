---
sidebar_position: 1
sidebar_label: fix
title: /qoq fix check loop, --skip-knip, and exit codes
description: How /qoq fix loops over format, lint, Knip, JSCPD, and Stylelint findings via check.mjs to return a PASS/FAIL gate verdict and exit codes.
keywords:
  - qoq fix
  - AI quality gate
  - Claude Code lint loop
  - check.mjs exit codes
  - skip-knip
  - ESLint Prettier Knip in one CLI
---

# `fix` — the check/fix loop

Tool findings only: format (Oxfmt or Prettier), lint (ESLint or Oxlint), Knip, JSCPD, Stylelint, and whatever else the project has enabled. Judgement calls are [`refactor`](./refactor.md)'s. This is the command every other one leans on, and the only one that invokes no other.

```text
/qoq fix                                  # qoq.config's srcPath
/qoq fix src/auth/token.ts src/auth/token.spec.ts
/qoq fix --skip-knip <files>              # mid-milestone only — see below
```

Given files, the verdict is about **those files and nothing else** — which matters because of who asks: [`execute`](./execute.md) needs to know whether _this ticket_ is clean and [`test`](./test.md) whether _this slice_ is, not whether the repo is.

```mermaid
flowchart TD
    CHK["run <b>scripts/check.mjs</b> — one Bash call<br/><i>check form (full) or ticket form (--skip-knip)<br/>PreToolUse hook refuses npx qoq --check<br/>and npm run qoq:check by hand</i>"]

    subgraph CHECKER["scripts/check.mjs flow"]
        direction TB
        S{"reports newer than scope<br/>and same mode + script<br/>(ticket: + same files)?"}
        S -->|"no — stale or missing"| RUN["clear old reports, run `npm run qoq:check -- --json`<br/><i>(or `qoq staged --json --skip-knip`<br/>for the ticket form)</i>"]
        S -->|"yes — current"| DIG
        RUN --> DIG["run `summarize.mjs &lt;report dir&gt;`<br/><i>drill capped groups via `--only` / `--file`</i>"]
        DIG --> SUM["print the <b>digest</b><br/>exit 0 clean · exit 3 findings ·<br/>anything else NO VERDICT"]
    end

    CHK --> S
    SUM -->|"exit 0"| OUT(["<b>done</b><br/>summarise every loop's fixes"])
    SUM -->|"exit 1 / 2"| NOV(["<b>NO VERDICT</b><br/>stop and report — never PASS"])
    SUM -->|"exit 3"| FIX["fix the findings"]

    FIX --> VERT["verify <b>against the owning tool only</b><br/>lint finding → re-run lint,<br/>not the whole suite"]
    VERT --> VT["then the <b>scoped</b> check —<br/>`test:one` on the touched files<br/><i>(the ones that have tests)</i> + `build`"]
    VT -->|fails| VREV["revert that fix,<br/>carry it as unfixable"]
    VT -->|passes| PROG
    VREV --> PROG["<b>notify user</b><br/>loop N: fixed X, N left"]
    PROG --> STUCK{"count went down?"}
    STUCK -->|no| OUT
    STUCK -->|yes| BUDGET{"3 loops<br/>since last ask?"}
    BUDGET -->|no| CHK
    BUDGET -->|yes| PERM(["<b>ASK THE USER</b><br/>keep going?"])
    PERM -.->|"yes — counter resets"| CHK
    PERM -.->|no| OUT

    classDef script fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px

    class CHECKER script
    class PERM,PROG,NOV user
```

## `--skip-knip` — the one tool with an opt-out

Scoping by reading the digest works for every tool but one. Knip answers a whole-repo question — is this export reachable — so a finding about a file _in_ scope is still computed from a repo where half the milestone doesn't exist yet. Mid-plan, an export ticket 4 will consume looks exactly like dead code to ticket 3, and the fix this command would apply is deleting it.

So [`execute`](./execute.md) passes `--skip-knip` on its per-ticket gate, and `fix` runs the `ticket` form of `check.mjs` instead of `check`:

```bash
node <skill>/scripts/check.mjs .qoq/reports --skip-knip <file>...
```

The `ticket` form runs `qoq staged` over those files with your `qoq:check` script's own flags forwarded (passing `--output .qoq/reports` so older CLIs write there too); `staged` never runs periodic tools, so Knip is the only skip. Before running, `check.mjs` empties the report directory so a leftover report from an earlier full run never puts a skipped tool's stale findings back into the digest. Reports are **never reused across the `ticket`/`full` boundary** in either direction, and a `ticket` run's reports are reused only for the exact files they were written over so one ticket's gate never passes on another's reports. A `ticket` run whose files are all deleted, or where every tool skipped (such as a docs-only ticket), exits `0` with a one-line message instead of failing with no reports.

The skip is **carried into the verdict line** — `PASS — 0 findings across 4 tools (knip skipped)` — because a caller reading a bare `PASS` will believe dead code was checked for. And only a caller who knows the code is mid-flight may ask for it: a bare `/qoq fix` never skips a tool on its own, since with no next ticket coming the finding is just true.

## How does the check run and why are manual checks refused?

At the top of every loop, `fix` runs `scripts/check.mjs` directly in one Bash call from the project root — no subagent is dispatched:

```bash
node <skill>/scripts/check.mjs .qoq/reports [<scope>...]
```

All command forms come from `references/cli.yaml`, where the report directory and the `check`, `ticket`, `fix`, `drill`, `baseline`, and `stderr_new` forms are stated **once**. `check.mjs` spawns your project's `qoq:check` script outside the Bash tool, reuses reports only when demonstrably current (newer than the scope, written by the same mode and script body, and over the same ticket files in `ticket` mode), clears stale reports before re-running, builds first if the CLI is symlinked, and prints the digest. Auto-fixes run your project's `qoq:fix` script verbatim.

**The `PreToolUse` hook refuses manual checks.** `scripts/npx-guard.mjs` blocks `npx qoq --check` (including `npm exec` / `npm x`) and `npm run qoq:check` when they actually run in Bash (exiting `2`, while skipping quoted arguments, comments, and plain heredoc bodies). Its refusal states that nothing in the call ran and prints the exact `node "<path>/check.mjs" .qoq/reports` command to use (adding `--skip-knip <file>...` for one ticket). Running the CLI by hand skips report reuse and stale-report cleanup, and floods context with thousands of report lines instead of a digest. The hook stays active for the rest of the session after a `qoq` run; `.claude/rules/qoq.md` tells ordinary post-run tasks to use the `check.mjs` command it prints (which runs the same `qoq:check` script).

**What do `check.mjs` exit codes mean?**

- **`0`** — clean (no findings). A `ticket` run whose files are all deleted or where every tool skipped also exits `0` with a one-line explanation (`none of the files exist, so only deletions are left` or `every tool skipped: nothing to check in these files`).
- **`3`** — findings reported in the digest.
- **Anything else (`1` or `2`)** — **`NO VERDICT`**, never `PASS`. Exit `2` means the project has no `qoq:check` script, the build failed, the CLI crashed, or (for the `ticket` form) `@ladamczyk/qoq-cli` is older than `6.4.1` and lacks `staged --json`. Exit `1` means Node could not start the script (wrong path or directory). On a crash, `fix` stops and reports:

```text
NO VERDICT — qoq CLI crashed (exit 2); lint, knip have no report
```

- **The digest and the drill-down, never raw `*-report.json` files.** Each CLI report is one minified line of JSON, so reading a "slice" of it reads the whole file. When a digest group is capped at `(+N more)` or a finding needs its exact line numbers, `fix` runs `cli.yaml`'s `drill` form (`summarize.mjs` with `--only <tool>[:<rule>]` and/or `--file <path>`), which prints every matching finding on its own `tool rule location message` line without re-running the CLI. Clone code is in no report; it is read from the source files at the drill form's line ranges:

```bash
node <skill>/scripts/summarize.mjs .qoq/reports --only lint:no-unused-vars
```

```text
lint no-unused-vars src/a.ts:1 error v0 unused
lint no-unused-vars src/a.ts:2 error v1 unused
...
8 finding(s)
```

## Verifying a fix

Two checks, answering different questions:

1. **The owning tool.** An ESLint finding is verified by re-running ESLint, a Prettier finding by Prettier — not the whole suite. The full re-check is the _next_ `check.mjs` call at the top of the loop, and that's what catches cross-tool damage: a Prettier rewrite reopening an ESLint rule, a deleted export turning up in Knip.
2. **The scoped check.** The owning tool says the finding is gone; it says nothing about whether the code still works. So each fix is followed by `test:one` on the touched files that have tests, plus `build` — unscoped, because there's no such thing as a scoped build and a fix that breaks the type graph shows up nowhere else.

A fix that fails the scoped check is reverted and carried as **unfixable**, and never retried. It stays in the digest, but the loop skips it from then on — otherwise every subsequent loop re-attempts the same fix, re-breaks the same test, and burns the budget on a known dead end.

## Why it loops

Fixes cascade: Prettier reformats a file and ESLint now has an opinion about it; a Knip-driven deletion makes another export unused. One pass is not enough, and pretending it is means handing back a "fixed" tree that fails the next check.

```text
loop 1  lint 12 → 3, format 4 → 0         (13 fixed, 3 left)
loop 2  lint 3 → 1, knip 0 → 2            (3 fixed, 3 left)
loop 3  lint 1 → 0, knip 2 → 2            (1 fixed, 2 left)

3 loops, 2 findings left. Keep going?
```

Three loops is a **budget, not a limit** — a yes resets the counter rather than buying one more pass, because the useful question is "is this still going somewhere", not "have we hit ten". And **stuck beats looping**: a loop that closes with the finding count no lower than it opened with stops and reports instead of asking, since asking about a loop that provably isn't going anywhere is just a slower no.

## The verdict

One line, with the digest underneath:

```text
PASS — 0 findings across 4 tools
```

```text
PASS — 0 findings across 4 tools (knip, npm skipped)
```

```text
FAIL — 2 findings left after 3 loops (1 unfixable: knip/unused-export src/api/legacy.ts)
```

That line exists for this command's callers — `refactor`'s green base, `execute`'s per-ticket gate, `test`'s per-slice gate. Same shape every time, so no caller has to parse a digest to learn whether it can carry on.

## The gate runs one thread up

A subagent composes nothing: it cannot dispatch another subagent. So `qoq-developer` and `qoq-tester` can neither run `fix` themselves nor reach around it into the CLI. They write, verify with the _project's own_ scripts, and hand back the list of files they touched; the command that dispatched them runs `fix` over exactly that list and resumes it on a `FAIL`, with the digest sent in.

```mermaid
flowchart TD
    G0["a command dispatches a writer<br/><i>(qoq-developer, qoq-tester)</i>"]
    G0 --> G1["the agent writes, then proves it<br/>runs with the <b>project's own</b><br/>`test:one` / `test` / `build`, then <b>npx qoq staged</b><br/>over its files <i>(qoq-developer adds<br/>--skip-knip)</i>"]
    G1 --> G2["hands back <b>the file list</b>"]
    G2 --> G3["<b>caller</b> dispatches<br/><b>qoq fix</b> over that list<br/><i>execute passes --skip-knip too;<br/>test doesn't — no next slice is coming</i>"]
    G3 -->|FAIL| G4{"budget<br/>spent?"}
    G4 -->|"no — resume it<br/>with the digest"| G1
    G4 -->|yes| G5(["<b>blocked</b> — bring the<br/>user the report"])
    G3 -->|PASS| G6(["gate passed —<br/>caller commits"])

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px
    class G5 user
    class G3 skill
```

Same gate, same scope, one thread up — and the retry budget moves with it, so an attempt is one dispatch-and-gate round rather than a loop inside the agent.
