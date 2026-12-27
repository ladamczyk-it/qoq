---
sidebar_position: 7
sidebar_label: test
title: /qoq test Vitest/Jest coverage, qoq-tester, and stderr
description: How /qoq test writes Vitest or Jest coverage with qoq-tester, enforces data-testid UI specs without copy assertions, and gates on Vitest/Jest stderr digests.
keywords:
  - qoq test
  - qoq-tester
  - Vitest Jest coverage Claude Code
  - data-testid testing conventions
  - vitest-stderr-digest
  - jest-stderr-digest
  - AI quality gate
  - Claude Code skill
---

# `test` — coverage for code that already exists

Unit and integration tests on Vitest or Jest. `runner` in `.claude/rules/qoq-scripts.md` says which of the two this project uses — a project with neither is a question, not a detection phase.

**One caller: a person asking for coverage over code that already exists.** That's what keeps this command to a single success condition — green, gated, tidy. A ticket's own assertions are not its work: [`execute`](./execute.md)'s `qoq-developer` raises them to the conventions itself, in the thread that wrote the implementation — it can't dispatch a subagent anyway, and a ticket arrives pre-sliced, which is the one thing this command's slicing exists to do.

Browser-driving suites are a different discipline whose conventions don't transfer; if one ever needs a command, it's a different command.

```mermaid
flowchart TD
    TARG["a path, or a behaviour to cover<br/><i>(one caller: a person asking for<br/>coverage over code that exists)</i>"]
    TARG --> TD1
    TD1["<b>project commands &amp; rules</b> — `.claude/rules/qoq-scripts.md`<br/>(runner · globals · commands) and `.claude/rules/qoq-tests*.md`<br/><i>loaded automatically, nothing rediscovered</i>"]
    TD1 --> TTDD{"<b>tdd</b> in the<br/>available-skills list?"}
    TTDD -->|"no — no proceed-without"| TTSTOP(["<b>stop</b> — install mattpocock-skills,<br/>then run again"])
    TTDD -->|yes| TSCOPE["<b>agree the seams</b> — propose what to test,<br/>unit or integration, what each catches<br/>and misses. wait for the answer"]

    TSCOPE --> TBASE["<b>run the full suite</b> —<br/>is the base green?<br/><i>digest on: report → `baseline.json`;<br/>entries in it count as red base</i>"]
    TBASE -->|"red"| TBASK(["<b>ASK THE USER</b> — pre-existing failures<br/>or stderr entries: skip them, or fix them first?"])
    TBASK -.->|"fix first"| TOLD["dispatch <b>qoq-tester</b><br/>over the failing specs"]
    TOLD --> TBASE
    TBASK -.->|"skip — recorded as the baseline"| TSLICE
    TBASE -->|"green"| TSLICE

    TSLICE["<b>slice the scope</b> — one coherent unit<br/>each: a file, a component, a behaviour"]
    TSLICE --> TDISP["dispatch <b>qoq-tester</b><br/>(Sonnet, <b>one slice at a time</b>)<br/>hands it: conventions · commands ·<br/>the slice + agreed seams · the baseline<br/><i>(+ stderr digest baseline path)</i>"]

    subgraph TESTER["qoq-tester flow <i>(everything the agent does)</i>"]
        direction TB
        A1["write the specs for this slice<br/><i>select UI by `data-testid` (adding one is<br/>its only source edit); assert i18n keys,<br/>never copy or exact versions</i>"]
        A1 --> A2["run `test:one` on exactly those specs —<br/><i>the project's own script,<br/>never the qoq CLI</i>"]
        A2 -->|"red"| A4
        A2 -->|"green"| A3["<b>the full suite</b> —<br/>against the baseline it was given<br/><i>digest on: `stderr-new.mjs` new entry is red</i>"]
        A3 -->|"green"| ASTG["<b>npx qoq staged</b> over those specs —<br/><i>seconds, and it spares a gate<br/>round on a lint finding</i>"]
        A3 -->|"red"| A4{"3 rewrites<br/>spent?"}
        A4 -->|"no — rewrite, don't patch"| A1
        A4 -->|"yes"| AHAND(["<b>hands back</b> — what it tried,<br/>the blocker verbatim, what's on disk.<br/><i>a subagent can't ask</i>"])
        ASTG --> ARET["return: <b>the files written</b>,<br/>what the suite says"]
    end

    TDISP --> A1
    AHAND --> TNARROW(["<b>ASK THE USER</b> — narrow this slice?<br/>fewer cases, one behaviour at a time —<br/>with the agent's blocker, quoted"])
    TNARROW -.->|"narrowed — counter resets"| TDISP
    TNARROW -.->|"no"| TSTOP2(["<b>stop</b> — report the blocker,<br/>nothing half-written left behind"])

    ARET --> TGATE["<b>qoq fix</b>, scoped to<br/>the files it returned —<br/><i>the gate, run from here</i>"]
    TGATE -->|FAIL| A4
    TGATE -->|"PASS, and fix changed files"| TRERUN["re-run the full suite —<br/>fix's own check is scoped"]
    TRERUN --> TMORE
    TGATE -->|"PASS, nothing changed"| TMORE{"slices<br/>left?"}
    TMORE -->|"yes — on the tree<br/>this one left green"| TDISP
    TMORE -->|"no"| TREF["<b>qoq refactor</b><br/>scope = every file written"]
    TREF --> TDONE(["<b>done</b> — tests green,<br/>gated, tidied. never .skip,<br/>never a loosened assertion"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px

    class TESTER agent
    class TNARROW,TBASK user
    class TGATE,TREF skill
```

## `tdd` first

Every spec this command writes sits on `tdd`. Before the seams are proposed: is it in the session's available-skills list, under any name? Not there → the run **stops**, even if its files are on disk: a disabled plugin stays in the cache, and the list is the only thing that knows it's off. `qoq-tester` lists `tdd` in its `skills:` frontmatter, so Claude Code preloads it — but an unresolved entry starts the agent without it, silently, so the check can't be skipped. A tester dispatched as `general-purpose` is told to invoke `tdd` with the Skill tool first.

**`tdd` isn't invoked on this thread**: loaded here, its red → green loop would pull the orchestrator into writing the specs itself, and the tester, the gate and the refactor would never run. The stop has no proceed-without — `tdd` normally arrives with qoq as a plugin dependency; install it with `/plugin install mattpocock-skills`, then run `test` again.

## Seams are agreed before anything is written

`tdd` writes no test at an unconfirmed seam. The public interfaces the scope exposes are worked out, and the **seams to test** are proposed — one line each on what it catches and what it misses, and whether it's a unit seam (one piece in isolation) or an integration seam (a flow across pieces) — then you answer. It's the one question asked before the baseline run, and it decides where the testing effort lands.

## The baseline run

The full suite runs **before anything is written**. A run afterwards can only tell you "something is red", not "_your_ file made it red" — and without that, a project with three pre-existing failures either blocks a command that did nothing wrong, or learns to shrug at real breakage.

A red base is a question, not a stop, and the two answers are genuinely different jobs:

- **Skip** records the failing specs as the baseline. They're excluded from the post-write judgement and reported at the end, untouched.
- **Fix first** is work this command is qualified to do — they're test files, its own material. They're rewritten under the same three-rewrite budget, then the base is re-checked.

When the [stderr digest](#how-does-vitest-stderr-digest-gating-work) reporter is configured (Vitest or Jest), the same base run's report is copied to `baseline.json`. Its entries are a red base of their own: shown to you with the same skip or fix-first choice as failing specs.

What it never does is quietly absorb them into the new work's result. (Unlike [`refactor`](./refactor.md), which stops dead on a red base — the failing thing there isn't its own material.)

## Slices, one at a time

The scope is cut into coherent units — a file, a component, a behaviour — and `qoq-tester` is dispatched once per slice, sequentially. Each slice ends with a full suite run whose whole purpose is attribution; if two agents are writing while it runs, a red result names neither of them. Sequential also means each slice starts from the tree the previous one left green.

N slices is N full-suite runs — that cost is the design, not an oversight. Every dispatch carries the path to `references/test-conventions.md` (project commands and house test rules load automatically from `.claude/rules/`), the slice with its agreed seams stated as narrowly as it can be stated, the baseline of already-red specs (with the stderr digest baseline's path when the reporter is on), and any specs already in place for this slice — a ticket's own hand-written assertions get rewritten to standard, not duplicated by a second file asserting the same thing.

`qoq-tester` writes tests and **only** tests: a spec that fails because the code under test is broken is a finding it reports, never a licence to edit production source. The **one exception** is adding a missing `data-testid` attribute to a component so a UI spec can select it — an attribute that changes no behaviour and is listed in `files`. A new stderr entry whose cause sits in the code under test (such as a missing React `key`) is a finding too: `qoq-tester` never fixes production code for it and hands back with the entry quoted.

## Two checks per slice, one refactor at the end

1. **The tester's own proof, before it hands back.** `test:one` on the specs it wrote — they have to run and pass — then the full suite against the baseline it was given, because a scoped run can't tell you a new spec broke someone else's through a shared setup file or a global mock. When the Vitest or Jest stderr digest reporter is on, `qoq-tester` also checks the full-suite report against the baseline with `scripts/stderr-new.mjs` — any new stderr entry blocks `green` just like a new test failure. Then `npx qoq staged` over those specs, reading all of its output regardless of exit code (JSCPD exits `0` under its threshold), which costs seconds and spares a gate round on a lint or duplication finding.
2. **[`fix`](./fix.md) from here, scoped to exactly those spec files.** This is the gate. It runs **last** rather than first, which inverts the obvious order for a reason: `fix` rewrites files — Prettier reformats, ESLint autofixes — so it has to be the thing that verifies its own rewrites, and it does, by re-running `test:one` on every file it touches and reverting any fix that goes red. A check placed before it would be validating a version about to change. If `fix` changed anything, the full suite is re-run before the next slice.

**`refactor` runs once, after the last slice**, scoped to every file written. Green and gated is not the same as good, and test files are where near-duplicate arrange blocks and copy-pasted setup pile up fastest — nothing in `fix` has an opinion about that. Once rather than per slice, because duplication _between_ specs is most of what there is to find, and that isn't visible until they all exist.

## A red result rewrites, it doesn't patch

When a slice comes back red the spec is **rewritten against what the run actually reported**, not amended in place. A spec patched to get past one assertion accumulates scaffolding that has nothing to do with the behaviour under test, and each amendment is judged against a file the previous amendment already reshaped. A gate `FAIL` lands in the same place for the same reason.

**Three rewrites, then the agent hands back and you're asked.** Running out isn't a report-and-stop; it's a question — three attempts at one slice that all end red usually means the slice was too wide to write in one go, and the smallest useful thing to ask for is fewer cases or one behaviour at a time. The agent returns `status: handoff` and you're asked with its `blocker` quoted verbatim. A narrowed slice resets the counter; a no ends the run with the blocker reported and the handoff's `files` removed — nothing half-written left behind.

## Conventions

`tdd` is the base — what a good test is, seams, mocking, the anti-patterns. The project's `.claude/rules/` (`qoq-tests.md`, `qoq-tests-react.md`, `qoq-tests-e2e.md`, installed by [`/qoq doctor`](./index.md#how-does-qoq-doctor-repair-qoq-files-and-clauderules)) hold the house test rules — React Testing Library, Playwright, MSW, and no drifting copy or version assertions — and load automatically by file path. `references/test-conventions.md` adds the Vitest and Jest stderr digest rules, the shared bar for which cases are worth a test (a realistic input plus the wrong result someone would get unnoticed, improving an existing test's data before adding another), and refusal-test rules (a refusal test also shows an allowed caller succeeding on the same record with a complete fake) on top of `tdd`, and the project's `.claude/rules/` win where the two conflict.

## Why do UI specs select by `data-testid` and skip copy or version assertions?

UI specs in both React Testing Library (`getByTestId`) and Playwright (`page.getByTestId(...)`) select every element they read or act on by `data-testid` — including buttons and text containers (`getByText` on a button is still a selection):

- **Stable hooks over incidental markup.** Copy, heading levels, roles, and translations change with design updates; a `data-testid` changes only on purpose. When an element has none, add one to the component (even `qoq-tester` is permitted that one edit). Query by role or label (`getByRole`, `getByLabelText`) only where a criterion itself is about accessibility, and never bypass Testing Library with `container.querySelector`.
- **Never assert copy.** Translators and designers own wording. In an i18n project, render with the i18n layer returning keys (using the project's test setup, or a `t` returning its key) and assert the key — e.g. `expect(btn).toHaveTextContent('order.retry')` — never the translated string. Without i18n, assert the element by `data-testid` and its state or behaviour rather than hardcoded wording. Data the spec itself passes in (such as an error message prop) is not copy and may be asserted.
- **Never assert exact versions.** No spec pins an exact version — not the package's own `package.json` version, not a dependency's, and not one inside a snapshot or printed output — because npm and the lockfile own versions. A spec may assert that a version is present or well-formed, never what exact string it equals.

## How does Vitest and Jest stderr digest gating work? {#how-does-vitest-stderr-digest-gating-work}

A passing test run that prints `act()` warnings, missing-`key` warnings, or stray `console.error` lines is hiding defects. The skill recommends [`@ladamczyk/vitest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/vitest-stderr-digest) for Vitest projects and [`@ladamczyk/jest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/jest-stderr-digest) for Jest projects — both write the same ranked JSON schema (the skill never installs either package itself, since configuring reporters edits your test config).

- **When it is on.** Active whenever the Vitest or Jest config lists its reporter package in `reporters`. The report sits at the reporter's `outputFile` option, or `.vitest/stderr-digest/report.json` by default for Vitest and `JEST_STDERR_DIGEST_OUTPUT` or `.jest/stderr-digest/report.json` for Jest.
- **New entries block green.** Because every run overwrites the report, the skill saves a baseline copy (`baseline.json` next to the report for `qoq test` and `qoq-developer`, and `baseline-m<N>.json` in the plan directory for `qoq execute`'s milestone gate so resumes and coverage-folder clears never lose it) and compares with `scripts/stderr-new.mjs`. An entry is **new** when the first line of its `message` is absent from the baseline — ignoring absolute paths, hex ids, and numbers just as the digest reporters do — or when its `files` list names a file not in the matching baseline entry; a higher `count` alone is not new. Always-loaded `.claude/rules/qoq.md` applies this same baseline comparison to ordinary code-changing sessions outside a `qoq` skill run too. Exit `0` means nothing new, `3` means new entries, and `2` means a usage or parse error:

  ```bash
  node <skill>/scripts/stderr-new.mjs .vitest/stderr-digest/baseline.json .vitest/stderr-digest/report.json
  ```

  ```text
  NEW Warning: An update was not wrapped in act(...) — a.test.tsx
        at Foo
  1 new, 0 in baseline
  ```

- **Fix the cause, never mute wholesale.** Fix the un-awaited update, unmocked request, or missing `key`. When the code under test logs deliberately as part of its contract, spy on `console.error` or `console.warn` inside that specific spec and assert the call (keeping it out of stderr while testing the contract). Global console mocks in setup files, `onConsoleLog` filters, and `silent` are forbidden because they hide future warnings alongside the current one.
