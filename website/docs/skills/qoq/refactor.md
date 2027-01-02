---
sidebar_position: 2
sidebar_label: refactor
title: /qoq refactor passes, qoq-refactorer, and --decisions auto
description: How /qoq refactor runs four judgement passes on a green base with qoq-refactorer, qoq-designer repo-wide smell reach, ponytail-review, and --decisions auto.
keywords:
  - qoq refactor
  - qoq-refactorer
  - qoq-designer
  - Claude Code refactoring skill
  - AI quality gate
  - ponytail-review
  - decisions auto
---

# `refactor` — green base, then four assessments

[`fix`](./fix.md) is the tool findings. This is the judgement calls, and it runs **after** the tools are quiet, one assessment at a time.

```text
/qoq refactor                                   # everything under qoq.config's srcPath
/qoq refactor src/modules/npm src/helpers       # those paths only
```

The default comes from `qoq.config.js`'s `srcPath` — the project already declared what its source is, and every other qoq tool respects it. Given paths, it runs on **those only**: four assessments over a large repo is a lot of reading, most refactoring intent is local, and it's what makes [`bump`](./bump.md)'s per-patch call practical.

![Workflow for /qoq refactor scoping paths, assessing opportunities, and applying verified refactors.](/diagrams/qoq-refactor.svg)

## The one external lens — checked before anything runs

Assessment 3 is `ponytail-review`, the only assessment the skill doesn't own. It's resolved from the available-skills list under whatever name that list gives it — a bare `ponytail-review` and a `ponytail:ponytail-review` don't resolve interchangeably, so the prefix is neither added nor stripped to make it look tidier.

**The check happens before the green base is even dispatched.** Missing means a quarter of the run is about to be silently downgraded, and one of the two answers is "install it and start over" — so it asks while a re-run is still free, rather than after a green base and two assessments:

> `ponytail-review` isn't installed, so assessment 3 (what can we delete?) can't run. Assessments 1, 2 and 4 are unaffected.
>
> - **Install and re-run** _(recommended)_ — then `/qoq refactor <scope>` again.
> - **Proceed without it** — you get 3 of 4 assessments. Nothing else asks what to delete: assessment 4 proposes structure, and runs unopposed without this.

That last clause is the point worth saying out loud. The four assessments are deliberately in tension — 3 argues for less code and 4 argues for shape — so dropping 3 doesn't just remove a pass, it removes the counterweight to the one that follows it. **Recommended is not a veto**: proceed-without is a real option, the remaining assessments run in full, and the skipped one is reported in the final summary rather than only in a message you scrolled past. Under `--decisions auto` there's nobody to ask — the assessment is skipped and the gap comes back as an advisory with the others.

## How does `qoq-refactorer` split the work with the main thread?

**`qoq-refactorer` (Sonnet, unnamed, `maxTurns: 200`) does the reading and the editing. The main thread only asks and dispatches.** Four assessments over a scope — especially at an [`execute`](./execute.md) milestone gate — are the largest read in a run, plus `ponytail-review`'s instructions loaded on every milestone. Running assessments 1–3 and every apply inside `qoq-refactorer` (with `ponytail:ponytail-review` preloaded by its `skills:` frontmatter) keeps all of that reading off the thread that carries the plan.

1. After checking `ponytail-review` availability, the main thread dispatches `qoq-refactorer` with the scope, decision mode (`interactive` or `auto`), skill path, and whether `ponytail-review` resolved. (On a manual install without registered plugin agents, the skill falls back to `general-purpose` at `sonnet` told to read `<skill>/agents/qoq-refactorer.md` and invoke `ponytail-review` via the Skill tool.)
2. `qoq-refactorer` runs the green base and assessments 1–3 in order, returning only a YAML block with no prose ahead of it. Under `interactive`, whenever an assessment has findings it pauses with `status: question`, the main thread asks you, and then resumes `qoq-refactorer` with your answer so it applies approved edits and re-greens before moving on.
3. After `qoq-refactorer` returns `status: done` on assessment 3, the main thread dispatches `qoq-designer` for assessment 4 (subagents cannot dispatch subagents), presents any interactive findings, and resumes `qoq-refactorer` with the designer's return and your decisions (or `auto`) to open the named pattern write-ups, apply, and re-green.

```yaml
status: done # red | question | done
assessment: 3
findings: []
applied:
  - { assessment: 1, at: 'src/a.ts:12-30', what: 'extracted toCents() from two copies' }
advisories: []
comments_removed: []
report:
  - 'A1 JSCPD: 1 applied, 1 not worth touching (coincidental)'
  - 'A2 conventions: none'
  - 'A3 ponytail: none'
unresolved: []
```

## Green base first

`qoq-refactorer` opens with `fix`'s loop over the same scope and goes no further until it comes back clean. Refactoring on top of live findings is guesswork — you can't tell what your change did from what was already broken, and the next `fix` rewrites your work anyway.

**Not green (`status: red`) → it stops, and doesn't ask.** `fix` has already asked its own "keep going?" and already reported what it couldn't solve; a second question about the same wall is noise. The base is scoped to the same paths, so a `refactor src/modules/npm` never stops on a finding in a file it will never touch.

## The four assessments

| #   | Assessment                         | Reads                                     |
| --- | ---------------------------------- | ----------------------------------------- |
| 1   | **JSCPD, honestly**                | the duplication report                    |
| 2   | **this project's own conventions** | how the surrounding code already does it  |
| 3   | **ponytail**                       | the `ponytail-review` lens                |
| 4   | **design**                         | `qoq-designer` — smells, then their reach |

**Sequentially, never in parallel.** They overlap by design — duplication is often a missing pattern, and ponytail's answer to a pattern is often "delete it". Run together they write conflicting patches into the same files. The order is cheapest-and-most-mechanical first, so the judgement-heavy passes read a smaller, already-deduplicated tree.

**"Honest" JSCPD** is the whole point of the word: the report lies in both directions — it hides real duplication under the configured threshold and flags coincidental similarity that means nothing. Honest means judging each block and saying out loud "this one isn't worth touching", not editing code until the number goes down.

**Assessment 2 is consistency, not catalogue.** It asks whether the code does things the way the rest of _this_ codebase already does them: naming, module shape, where errors are handled, how config is threaded through. Assessment 4 asks the different question of whether it's the right pattern at all — code can be consistently wrong, or textbook and unlike everything around it.

**Every assessment's findings pass through the project's `.claude/rules/` and `references/code-conventions.md` before they're applied** — ponytail's included, whose whole job is deletion. Names are part of assessment 2's consistency question, and a name that needs a comment is a name to change. A finding that removes or rewrites a pre-existing comment needs a reason those rules accept, or the comment stays; each removal is reported verbatim with its reason, and goes into the commit body if the run is committed.

A missing lens is a reported gap, never improvised around with a substitute pass.

## Assessment 4 — `qoq-designer`, and the file it hands back

**No code in the scope → skip it.** A scope containing only docs, translations, or value-only configuration has no shape to judge and reports `skipped — no code in scope` (even under `--decisions auto`). One file with a function in it is code.

`qoq-designer` is dispatched over the same scope with:

- the scope, the project root, and the skill path;
- **recent commits per file** over the last six months (`git log --since="6 months ago" --format= --name-only -- <scope> | sort | uniq -c`) — evidence that a seam keeps being edited once a smell is found, never a reason to hunt one;
- **declined findings** from any `declined` entries on the plan's **Design** lines (outside a plan, none) — raised again only if the code changed or its cost grew.

It works out which stack the scope is **actually** written in — from the scope's files, not from `package.json`, because a scope of server modules in a React project is not a React scope — reads `assets/patterns/index.md` (the smell→pattern routing table) plus the per-stack table that scope needs (`react/index.md`), and hunts smells inside the scope first. For each confirmed smell with a real cost (up to the three costliest), it **follows the smell through the rest of the repo** — looking for the same decision in another form, drifted copies (both sides quoted), callers, and any helper that already solves it — and **only then** opens the one matching pattern write-up to test fit (`"doesn't fit"` is a valid result). It never edits. Each finding opens with one line: the problem, the fix, and the pattern in the form you'd use (for example, `Strategy, light form`).

**A finding may reach past the scope; an unattended change may not.** When a fix touches a file outside the scope, it is a judgement finding whatever its size (never applied unattended under `--decisions auto`). The whole finding is reported so you choose whether to widen the run, open a follow-up milestone or issue, or decline — fixing only the copies in scope hides the one that drifted.

When a finding is applied, the resumed `qoq-refactorer` reads the write-up it named — and only that one — because the worked before/after belongs in the thread that edits. The main thread never opens the catalogue. **Smell first, catalogue second** stays the rule: pattern documentation argues for its pattern, so reading a write-up before confirming a smell in the code turns a smell hunt into a pattern hunt; opening the one write-up only after the smell is fixed by code evidence can falsify the fit without widening it.

Every write-up leads with **the cheaper thing the language or framework already offers**: a function parameter, a discriminated union, a `Record` of handlers, a module — or, for most of the React rows, passing `children` instead of the data a subtree needs. A pattern that buys nothing over a union type is ceremony proposed to a codebase that just finished assessment 3, and you'd be right to decline it. The pattern's name is a label at the end of the line, not the argument; the cost it removes is.

A general-purpose design-pattern reviewer is never substituted for it: those teach the Java-shaped GoF forms, and a TypeScript codebase reaching for `AbstractFactory` where a discriminated union does the job is worse than no assessment at all.

## Approve, apply, re-green

1. **No findings → next assessment.** Nothing to say, nothing to ask.
2. **Findings → ask, always.** `fix` applies tool findings without asking because a lint rule isn't a matter of taste. These are: every one changes shape, not correctness. Approval is **per assessment**, never once up front for all four — the user who wants deduplication hasn't thereby asked for a pattern swap.
3. **Declined → next assessment, unchanged.** A no is an answer, not a retry.
4. **Approved → resume `qoq-refactorer` with the answer.** It applies the approved changes, then runs `fix` again. Reshaping code produces new formatting and lint findings, and the next assessment deserves the same green base the first one got.

Everything is reported at the end, per assessment, from `qoq-refactorer`'s `report` lines plus assessment 4 — including the ones that found nothing and the ones you declined.

## `--decisions auto`

**`auto` changes who decides, never what runs.** The green base and all four assessments run exactly as above, in order, with `qoq-designer` dispatched for assessment 4 unless the scope has no code. That most of their findings come back as advisories is no reason to skip one: an assessment never run returns no advisories, and that reads the same as a clean one. Reading the scope yourself in place of an assessment is the improvised substitute pass the rule above forbids, and each of the four is reported separately — its findings, `none`, or `skipped — <why>` — because that is what a caller writes down. Under `auto`, any design fix that touches a file outside the scope is returned as an advisory.

Two callers can't stop to answer four questions: [`execute`](./execute.md)'s milestone gate, which runs with nobody watching, and [`bump`](./bump.md), which would otherwise ask per patch on top of its own sign-off. So the interactive behaviour above stays the default, and there's one flag:

|                                                                     | interactive _(default)_   | `--decisions auto`                            |
| ------------------------------------------------------------------- | ------------------------- | --------------------------------------------- |
| **mechanical** finding — formatting-shaped, one obvious rewrite     | asked about with the rest | **applied**                                   |
| **judgement** finding — a different shape, a pattern swap, deletion | asked about               | **returned as an advisory, nothing changed**  |
| removing or rewriting a comment that predates the run               | asked about               | **returned as an advisory, nothing changed**  |
| what the caller gets                                                | what it applied           | what it applied, plus every advisory verbatim |

The split is the same line `fix` and `refactor` already draw between them: a finding with exactly one sensible resolution isn't a matter of taste; a finding that changes shape is. `auto` doesn't lower the bar, it declines to guess — and advisories belong to whoever asked, so the milestone gate records them in the milestone summary and `bump` carries them into its per-package report.
