---
sidebar_position: 6
sidebar_label: execute
title: /qoq execute TDD delivery loop, gates, and stacked PRs
description: How /qoq execute delivers a qoq plan under TDD with qoq-test-advisor, pre-commit gates, sheriff, review, visual sign-off, stacked PRs, and retro.
keywords:
  - qoq execute
  - qoq delivery loop
  - TDD Claude Code agent
  - AI quality gate
  - guardrails for AI coding agents
  - qoq-developer
  - visual sign-off
  - stacked pull requests
---

# `execute` — an approved plan in, delivered milestones out

Run a plan to completion by dispatching every ticket to a `qoq-developer` at the tier the plan already assigned. This command **never implements anything itself** — its whole job is dispatch, gates, status, and recording delivery.

```mermaid
flowchart TD
    EARG["plan directory — ./.qoq/plans/[plan]/<br/><i>omitted → asks, unless exactly<br/>one plan is approved</i>"]
    EARG --> ESRC{"--source"}
    ESRC -->|"jira / linear / trello"| EIMP["<b>import</b> — ask which epic/milestone/list,<br/>read it and its tickets into a plan directory,<br/>then continue as if it had always existed"]
    EIMP --> ELOAD
    ESRC -->|"local (default)"| ELOAD["<b>load the plan, fresh from disk</b><br/>index.md's header, then <b>ticket-brief.mjs</b> —<br/>next milestone, statuses, next brief; no Logs"]
    ELOAD --> EDRAFT{"Plan status<br/>approved?"}
    EDRAFT -->|draft| EBACK["back to <b>qoq plan</b> —<br/>it was never signed off"]
    EDRAFT -->|approved| EPROG{"any ticket<br/>in-progress?"}
    EPROG -->|"yes — a dead run"| ERECON["reconcile against git log:<br/>committed → done,<br/>otherwise re-dispatch"]
    EPROG -->|no| EBRANCH
    ERECON --> EBRANCH["<b>base branch</b> — header, else --base,<br/>else <b>ASK</b> once (suggest default) ·<br/>`git switch -c plan/[name] &lt;base&gt;`"]
    EBRANCH --> EPRE["<b>qoq-pr-manager preflight</b><br/>prLines · gh · gh-stack · auth · merge commits"]
    EPRE --> EDOM
    EDOM["<b>domain docs</b> — if staged glossary.md / adr/<br/>and no Domain docs header: merge terms,<br/>number ADRs, commit docs:, stamp header"]
    EDOM --> ESTART["<b>starting check</b> — before a milestone's first<br/>todo ticket: unscoped `check.mjs`<br/><i>findings → ASK fix first or carry on (Starting findings)</i>"]
    ESTART --> EWAVE

    EWAVE["<b>next ticket</b> — the first whose<br/>deps are all done, in plan order"]
    EWAVE --> ELIM{"--session-limit or<br/>--weekly-limit given?"}
    ELIM -->|"neither — no gate at all"| EADV
    ELIM -->|yes| EUSAGE["<b>usage-check.mjs</b>, before <i>each</i> dispatch<br/><i>show its headroom line verbatim</i>"]
    EUSAGE -->|"exit 1 — limit reached"| EUASK(["<b>ASK THE USER</b> — carry on anyway?<br/><i>a yes disarms the gate for this run;<br/>a no leaves the ticket resumable,<br/>not blocked, and files no outcome</i>"])
    EUASK -.-> EADV
    EUSAGE -->|"exit 0"| EADV

    EADV["<b>qoq-test-advisor</b> (Sonnet, read-only · or agy via config)<br/>if Files name a spec &amp; no saved list: suggest cases<br/>criteria leave unsaid + contradiction notes <i>(advice only)</i>"]
    EADV --> EDISP

    EDISP["dispatch <b>one qoq-developer</b> (unnamed) —<br/>model = the ticket's tier · Context · Files ·<br/>criteria · <b>Contracts</b> · <b>Suggested cases</b> · budget (3 or Attempt cap)<br/><i>never the Scenarios — journey-level</i>"]

    subgraph EDEV["qoq-developer flow — tdd: red → green"]
        direction TB
        T1["<b>red</b> — one criterion at a time:<br/>a failing assertion, proved red<br/><i>digest on: save `baseline.json` first</i>"]
        T1 --> T2["<b>green</b> — minimum that turns it green,<br/>answer its suggested cases, then next"]
        T2 --> T3["<b>break &amp; restore</b> — break each criterion &amp; covered<br/>case, see a test fail, restore → `proof`"]
        T3 --> T4["<b>prove it</b> — the project's own `test:one`<br/>+ `build` <i>(digest on: `stderr-new.mjs` clean)</i>,<br/>then <b>npx qoq staged --skip-knip</b><br/><i>(read whole, even on exit 0)</i>"]
        T4 -->|"red"| T5{"3 attempts<br/>spent?"}
        T5 -->|no| T2
        T5 -->|"yes"| THAND(["<b>handoff report</b> —<br/>never narrow the ticket,<br/>never weaken the gate"])
        T4 -->|"green"| TRET["hand back: <b>YAML block only</b><br/><i>files, specs, proof, cases, advisories</i>"]
    end

    EDISP --> T1
    TRET --> EGATE["<b>Gate 1 — qoq fix --skip-knip</b>, scoped to<br/>the files it returned<br/><i>first, because it rewrites formatting</i>"]
    EGATE -->|FAIL| T5
    EGATE -->|PASS| EREV["<b>Gate 2 — qoq-test-reviewer</b> (Sonnet, read-only)<br/>named integrity defects only · re-review checks fixes<br/><i>reads fresh — never sees suggested cases</i>"]
    EREV -->|"REJECTED — passed back verbatim"| T5
    EREV -->|APPROVED| TCOM["commit exactly this ticket's files,<br/><b>--no-verify</b> — the gates just ran<br/>+ tick each criterion with the<br/><b>assertion the gate mapped to it</b>"]
    TCOM --> EDONE["<b>Status: done</b> + commit hash"]
    THAND --> EESC{"a tier<br/>above?"}
    EESC -->|"yes — fresh dispatch with<br/>the report pasted in"| EDISP
    EESC -->|"no — top rung already"| EBLOCK(["<b>Status: blocked</b> — bring the<br/>user the report: bad ticket,<br/>or session model too small"])
    EDONE --> EREC["<b>estimate.mjs --record</b> —<br/>outcome · attempts · attribution"]
    EBLOCK --> EREC
    EREC --> EMORE{"tickets left in<br/>the milestone?"}
    EMORE -->|yes| EWAVE
    EMORE -->|no| EMGATE["<b>milestone gate</b><br/>qoq refactor --decisions auto over<br/>`ticket-brief.mjs --union` <i>(in qoq-refactorer +<br/>qoq-designer; green base has Knip on)</i>,<br/>then <b>full</b> suite + build <i>(digest on:<br/>`stderr-new.mjs --accepted` vs plan dir `baseline-m&lt;N&gt;.json`)</i>"]
    EMGATE -->|red| ENEW["write the failure up as a new<br/>ticket — sized, rated, dispatched"]
    ENEW --> EWAVE
    EMGATE -->|green| ESH["<b>sheriff → review → visual sign-off</b><br/>security sweep · two-axis review <i>(or agy via config)</i> ·<br/>screenshots at judged widths if Visual sign-off isn't no (stops on review pages)"]
    ESH -->|red| ENEW
    ESH -->|green| EDOCS["<b>document</b> — only with docs on<br/>qoq-scribe in plan mode, then a<br/>docs(m&lt;N&gt;) commit<br/><i>never stops the run</i>"]
    EDOCS --> EARCH["<b>deliver</b> — retro if retried · Outcome block<br/>on the milestone file · index row delivered ·<br/>later Context updated · commit<br/>`docs(plan): deliver M&lt;N&gt;` (--no-verify --allow-empty)<br/>+ <b>qoq-pr-manager publish</b>"]
    EARCH -.->|"hook: context ≥ 70% of<br/>auto-compact window"| ECOMPACT(["<b>ASK once</b> — `/compact` now,<br/>then `/qoq execute` resumes from disk,<br/>or carry on <i>(also after a ticket commit)</i>"])
    EARCH --> EMS{"milestones<br/>left?"}
    EMS -->|yes| EWAVE
    EMS -->|no| EFIN(["<b>done</b> — final retro · sign-off ·<br/>publish --final → last PR"])

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px

    class EADV,EDEV,EREV,ESH,EPRE agent
    class EUASK,ECOMPACT user
    class EBACK,EMGATE,EGATE skill
```

## Where the plan comes from — `--source`

`--source local` is the default and needs nothing: a plan directory (`.qoq/plans/<plan>/`, or its `index.md`), or the single approved plan under `./.qoq/plans/` when the argument is omitted.

**A plan is a directory.** A bare `.qoq/plans/<name>.md` is the single-file layout from before v7.0.0, and nothing here reads it: the run says so in one line, names the file, and stops. It isn't converted — a delivered one is history as it stands, and a live one is re-planned with [`plan`](./plan.md).

`--source jira|linear|trello` is **experimental**, on the same per-project switch as [`plan --tool`](./plan.md#--tool--where-the-tickets-end-up): `future.unstable_skill_plan_<tool>: true` in `qoq.config`. It's checked first; with the switch off the run stops in one line naming it, before anything is asked or read from the tracker. With it on, it asks which milestone to run, reads it and its tickets into a plan directory, and then continues **as if it had always existed**. Nothing after the import knows or cares where the tickets came from, which is the whole point of importing rather than executing against a tracker — [`plan --tool`](./plan.md#--tool--where-the-tickets-end-up) is the same road in the other direction, and the plan directory is the source of truth in both.

One thing from the import reaches into the loop: on an imported plan, a ticket arriving at `done` or `blocked` also writes its status label and commit back to the tracker. That is the only write, and it's a **label**, never a workflow column.

## Loading and resuming

Installed as the Claude Code plugin, qoq also shows the run's progress in a band above the prompt: once the session reads or edits an approved or in-progress plan under `.qoq/plans/`, the band rereads it after every tool call — tickets done and a percentage, or one column per milestone in the details view. The skill knows nothing of it.

**Load the plan fresh from disk every time**, resume or not: the files are the state, and an in-memory copy from earlier in the session goes stale the moment a ticket writes its commit hash back.

- `index.md`'s header is read once per run. Then, before every ticket, `execute` runs `node <skill>/scripts/ticket-brief.mjs .qoq/plans/<plan>/`: it prints which milestone is next — the first row neither `delivered` nor `withdrawn` whose **Depends on** rows are all `delivered` — its tickets' status, and the next ticket's spec plus the milestone's **Contracts** verbatim, omitting growing `Log` and `Execution` blocks. `ticket-brief.mjs` resolves ticket `Depends on` references across every milestone (met when that ticket is `done` or its milestone is `delivered`); if no ticket is runnable while `todo` tickets remain, it lists what each `todo` ticket waits on and `execute` reports the waits and stops rather than entering the milestone gate. The milestone file itself is read only when writing to it, and **nothing else of the plan** is loaded: a delivered milestone's file is history, and a later one's tickets aren't this run's business until their turn. What an earlier milestone established reaches them through their own **Context**, written at delivery. The one exception is the end-of-plan pass, which reads every milestone's **Outcome** block.

- **A plan with a `Feature` header line** is one repo's share of a [cross-repo feature](./plan.md#a-repos-share-of-a-feature). The cross-repo answer comes from `qoq`'s `scripts/feature-status.mjs`, and its `next` entry for this repo is the next milestone. A `<repo>:M<N>` dependency, or a master milestone that hasn't passed integration yet, counts like any other dependency that isn't delivered. When `next.runnable` is false the run stops at that milestone boundary and reports what `waitingOn` lists — a normal pause, not a blocked ticket. Every question the run would ask you goes to the chief of staff named in the launch prompt, with `SendMessage`, after the plan file is written.
- A ticket sitting at `in-progress` means a previous run died mid-flight. It's reconciled against `git log` — files committed → mark it `done`, otherwise re-dispatch — rather than asking you to remember what happened.
- `Plan status: draft` goes back to [`plan`](./plan.md). An unapproved plan doesn't get executed.
- **Base branch.** Uses the plan header's **`Base branch`**, else the branch you named (`--base <branch>` or in words), else asks once — suggesting the default branch — and writes it into `index.md`'s header. It is the only question asked about branches and pull requests. Then, unless already on the plan's branch (a cross-repo feature plan's `feature/<slug>`), `execute` runs `git switch -c plan/<name> <base>` and tells you.

### Domain docs

After the branch check and before the first ticket dispatch, `execute` applies any domain docs that [`plan`](./plan.md#phase-1--the-requirements-get-sharpened-first) staged in `.qoq/plans/<plan>/glossary.md` and `.qoq/plans/<plan>/adr/*.md`. This step is skipped when neither exists (an imported plan has none) or when `index.md` already carries a **`Domain docs`** header.

- **Terms** merge into the root `GLOSSARY.md`, one at a time. A new term is added, an identical definition is skipped, and a term the root defines differently prompts you (or the chief of staff on a cross-repo feature plan) before ticket 1 so existing code never silently changes meaning.
- **ADRs** move into `docs/adr/`, each taking the next free sequential number at move time (they stay unnumbered while staged so parallel plans never claim the same number), with links between them rewritten to the new filenames.

The merged glossary and numbered ADRs land in their own commit (`docs: glossary and ADRs for <plan>`, with `--no-verify` like a ticket commit), and `execute` stamps `Domain docs: applied <hash>` on `index.md`. Because you already reviewed the staged files at approval, nothing is asked unless a term clashes, and the header ensures a resumed run never applies them twice.

### Starting check

Before a milestone's baseline runs and its first ticket dispatches, `execute` runs `scripts/check.mjs` with no scope (never `npm run qoq:check`, which the `PreToolUse` hook refuses) so pre-existing findings on the branch aren't charged to the first ticket. It runs **only while every ticket of that milestone is still `todo` or `withdrawn`** — once a ticket has started, a resume skips it and says so, because Knip would flag exports a later ticket consumes:

```bash
node <skill>/scripts/check.mjs .qoq/reports
```

- **Exit `0`** → carry on.
- **Exit `3`** → show the findings and ask, unless `index.md`'s **`Starting findings`** header already lists them all:
  - **Fix first** (recommended): runs `qoq fix`, then commits the cleanup on its own (`chore: clear findings before M<N>`, `--no-verify`), keeping any export a ticket's **Context** or **Contracts** names.
  - **Carry on**: records them in `index.md`'s **`Starting findings`** header so a resume doesn't ask about them again. No gate is loosened — a finding in a file a ticket touches is still fixed there, while any other goes on **Gate evidence**, never into a ticket.
- **Anything else** → `NO VERDICT`: report it and stop.

## One ticket at a time

Tickets go out singly, in dependency order then plan order — the first whose dependencies are all `done`. No parallel mode exists, and no flag for one: two subagents committing into one index is a failure no gate catches. Because only one ticket is ever in flight, there's also no disjoint-`Files` constraint to maintain and no per-ticket scratch directory to isolate.

Every dispatch goes out **unnamed** (resumed by its returned id, so finished developers do not linger as idle teammates) and carries, verbatim: the ticket's **id**, **Context**, **Files**, **Acceptance criteria**, and the **milestone's `Contracts`** — pasted straight from `ticket-brief.mjs`'s output from `next:` on (never "see the plan", which resolves to nothing on the other side; `Contracts: none` is a normal value passed as such) — the ticket's **Suggested cases** and advisor `notes` when it has any, the paths to the skill's **test and code conventions** (`references/test-conventions.md` and `references/code-conventions.md`; project commands and house rules load automatically from `.claude/rules/`), the **model** for the ticket's tier, and the attempt budget (three, or the ticket's **`Attempt cap`**) with explicit permission to hand the ticket back. After a failed gate the developer is resumed with the digest or verdict verbatim and which attempt this is; a fresh re-dispatch carries the full brief and the last return pasted in whole too. The orchestrator adds **no limit of its own** on code inside `Files` in a dispatch or resume — any needed limit belongs in the ticket's **Context**, already checked against the lint gate.

**Not the milestone's `Scenarios`.** Those are journey-level and a ticket is not — they'd be context the developer can't act on, and the one thing worse than missing context is context that invites work outside the `Files` list.

The ticket's **`Log`** is written at each transition — dispatch, each gate verdict, each re-dispatch (`resumed` or `fresh`), `done` or `blocked` with the hash. A failure line has a fixed shape — gate, category, evidence — because it's all the [retro](#the-retro) reads. It's orchestrator-written because only this thread sees the transitions: `Status` says where a ticket ended, and the `Log` is the only thing that says how it got there.

## Spending limits, when you ask for them

`--session-limit <pct>` and `--weekly-limit <pct>` cap how much of the 5-hour and 7-day limits a run may consume on Claude and `agy` alike. Add `-cc` or `-agy` (`--session-limit-agy 80`) to cap one engine only. An engine no flag names has no gate; one with a single window gets `100` for the other.

**Neither flag given, no gate** — no check, no number printed, nothing fetched. A plan run left alone finishes; someone who wants a ceiling says so, and only they pay for the per-ticket call.

Armed, `usage-check.mjs` runs **before dispatching each ticket** rather than once at the start — the answer moves while the run does — and its headroom line is shown to you verbatim, because a gate you can't see working isn't the gate you asked for.

| Result                               | What happens                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| exit `0`                             | dispatch the ticket                                                                                                                                                                                                                                                                                                                                             |
| exit `1` — a limit reached           | stop and ask. A **yes** disarms the gate for the rest of the run — the number only climbs, so re-asking before every remaining ticket is the same question over and over. A **no** ends the run cleanly: the ticket keeps its status, `qoq execute <plan>` resumes it once the window rolls over, and it is **not** `blocked` and files **no** estimate outcome |
| `usage unavailable` (still exit `0`) | say so in one line and carry on — an outage isn't a reason to wedge a plan, and the account's real limits enforce themselves regardless                                                                                                                                                                                                                         |

## How does `qoq-test-advisor` suggest test cases before code is written?

Before dispatching `qoq-developer`, every ticket whose **Files** name a spec gets one read-only **`qoq-test-advisor`** dispatch (Sonnet, or `gemini-helium-high` on [Antigravity (`agy`)](./index.md#how-does-experimental-antigravity-agy-delegation-work) when `future.unstable_skill_agy_test_advisor: true` is set in `qoq.config` — config-only, with cold fallback to Claude). A ticket with no spec skips it.

It reads the ticket brief (`ticket-brief.mjs` from `next:` on) and `references/test-conventions.md`, inspects the files the ticket touches and their callers, and suggests only the cases the ticket's criteria leave unsaid that meet the shared bar: **a realistic input** plus **the wrong result** someone would get unnoticed (never line-coverage targets or imaginable code edits). It also returns `notes` if the ticket contradicts itself or the code:

```yaml
status: suggested # or none, with cases: []
cases:
  - id: C1
    source: AC-2
    input: 'the base branch moved on since the last review, same branch name'
    expect: 'only the new changes are shown'
    risk: 'every follow-up review silently shows the whole diff again'
notes:
  - 'AC-3 says seconds, the Contract returns milliseconds'
```

- **Saved and reused.** The returned list is saved under **Suggested cases** in the ticket's Execution section (or `none`) and reused on resumes and escalations unless the ticket's text changed. Its `notes` go on the ticket's **Advisories** line and to `qoq-developer`, which checks them before its first red run so a real contradiction becomes a `plan` hand-back before any code is written.
- **Advice only, never a second gate.** It never blocks and costs no attempt; a missing or unparseable return adds a `Log` line and `qoq-developer` proceeds without a list. `qoq-test-reviewer` never sees the list or the developer's answers to it — whoever proposes a list grades against it and inherits its gaps, so Gate 2 always reads the finished specs fresh.

## The ticket is red → green; refactoring is the milestone's

**The ticket runs `tdd`'s loop**: one acceptance criterion at a time, a failing assertion proved red, then the minimum that turns it green, then the next. The milestone's `Contracts` and the ticket's criteria are the pre-agreed seams `tdd` requires — you approved them with the plan, so nothing is asked again here.

**Refactoring is not in the ticket.** `tdd` puts it in review, and here review is the milestone: `refactor --decisions auto` over every file the milestone's tickets touched — the first moment those tickets exist as one piece of code, and the only scope where duplication across four tickets, a now-dead export, or three tickets that each picked a different shape is visible at all. That's also why there's no per-ticket standards pass and no complexity-driven routing table: a `trivial` ticket and a `judgment-heavy` one run identical steps at different tiers.

### Two gates per ticket, in this order

```text
developer hands back → qoq fix --skip-knip (scoped) → qoq-test-reviewer → commit --no-verify
```

The developer returns a fixed YAML block — `status`, `files`, `specs`, `proof`, `cases`, `advisories`, `comments_removed`, and on a handoff a `blocker`, its `blocker_kind` and its `blocker_category` (one of the [retro](#the-retro)'s failure categories). For each suggested case from `qoq-test-advisor`, the developer either covers it (with its own red → green turn or better data in an existing test) or skips it with a reason (`skipped — <reason>`) and records each answer in `cases`. Before its first hand-back, the developer **breaks and restores** each criterion and each covered case so the code gives the wrong result it guards against, runs `test:one` to see a test fail, and records each break in `proof` (for a spec no agent may run, it writes `not run:` lines stating which wrong behaviour would fail each assertion). A workaround that mutates an argument, global, or resource owned by the caller is a blocker rather than a fix. On `green`, it returns only that YAML block with no prose ahead of it, so the orchestrating thread never accumulates unused narrative across tickets (on `handoff`, brief prose precedes the block to brief the next tier). **`status: handoff` runs neither gate.** `blocker_kind: model` goes straight to [Escalation](#escalation). A return with no hand-back block, a resume whose return never arrives, or a `green` block whose `proof` leaves out a criterion or whose `cases` leaves out a suggested case gets one `SendMessage` asking for the missing block, proof, or case answers — no attempt spent, logged as `hand-back re-requested` — before any gate runs on the tree (each answer is written beside its case on the ticket; a skip with a reason stands and is never sent back); still none, or a `maxTurns` stop, goes to [Escalation](#escalation). `blocker_kind: plan` doesn't escalate, because the blocker is in the ticket and no tier is allowed to change the ticket: you get the `blocker` verbatim and are asked what the plan should say. The plan is edited only with your answer, then the ticket is dispatched fresh at its own tier with a fresh budget — it's a different ticket now, and its estimate is filed as `scope-expansion`.

Reviewers at any gate are dispatched only once the evidence they read (the hand-back return, report file, or commit) is confirmed written.

A Gate 2 `APPROVED` carrying a `contract:` advisory (specs faithful to a Contract that itself looks wrong) also takes that `plan` path before the commit, using the advisory as the `blocker` so a wrong Contract is caught before milestone review. If you keep the Contract, the ticket commits as usual.

**Gate 1 — [`fix --skip-knip`](./fix.md#--skip-knip--the-one-tool-with-an-opt-out), scoped** to the developer's `files`, spec and source both, because the verdict has to be about this ticket and nothing else.

**Knip is off here, and it's the only tool that is.** Scoping the others is just reading the digest for the ticket's files; Knip can't be scoped that way, because what it answers — is this export reachable — is computed from the whole repo, and mid-milestone that repo is missing every ticket after this one. An export ticket 4 consumes is unreachable while ticket 3 is the newest code on disk, so Knip reports it, the gate FAILs, and the developer is sent back to delete the thing the plan told it to build. The finding isn't early; it's false. The developer's own scoped run drops it for the same reason (`npx qoq staged --skip-knip`, reading all of its output even at exit `0`, since per-tool findings aren't repeated in the summary and JSCPD exits `0` under its threshold while Gate 1 still counts clones touching its files; format-only findings don't block hand-back because Gate 1 rewrites them); Prettier/Oxfmt, ESLint/Oxlint, JSCPD and the rest are properties of the file in front of them and stay on.

**Shared-state test leak check after Gate 1.** A ticket that adds a spec under shared-state test config (`globalSetup`, `isolate: false`, a single worker, or a setup file opening a database, server, or shared fixture) also runs the project's full `test` command once after Gate 1 passes. A scoped run only sees the new spec, so catching a cross-file leak here prevents it from surfacing at the milestone gate; a failure counts as a Gate 1 `FAIL` with the other file's failure as the digest.

**Gate 2 — `qoq-test-reviewer`**, read-only, over the developer's `specs`. Its dispatch carries those files, the ticket's acceptance criteria, the milestone's `Contracts`, the path to the skill's test conventions, and any `not run:` lines from `proof` (the other `proof` lines, the suggested cases, and the developer's `cases` answers stay on the main thread so the reviewer reads fresh). On a re-review, it also carries the last verdict verbatim; after a changed ticket or Contract, the next review is a first review again.

**`fix` runs first because it rewrites formatting** — there's no point spending a semantic read on text that's about to change.

**Gate 2 sits before the commit, and that's the whole argument for its cost.** A ticket marked `done` whose tests assert nothing isn't a deferred problem — it's a false statement this file then propagates: a `success` filed with the estimator, downstream tickets built on a behaviour nothing pins, and an Outcome block claiming delivery. Catching it a milestone later means unwinding all three. It's a separate fresh agent rather than a read on this thread for two reasons: the reading volume is what dispatching exists to keep out of the orchestrating context, and this thread is holding the developer's own report, which primes it to accept. `qoq-test-reviewer` rejects only on a **closed list of integrity grounds** — a criterion with no assertion, an assertion that can't fail, a tautology, an implementation-coupled spec, or a stated behaviour no test reaches or checks too loosely (such as a test double ignoring the argument under test, a cap never reached, a refusal with no allowed caller beside it, or an assertion looser than the criterion's value, naming the input and wrong result) — and lists every defect in its first verdict. Designing other implementations that would also pass is an **advisory** (recorded on the ticket's **Advisories** line on `APPROVED`, never sending the developer back), not a rejection; choosing cases up front is `qoq-test-advisor`'s job. A **re-review checks only the fixes** for the cited defects and the assertions written or changed to answer them — anything else noticed is an advisory, so the target never moves across rounds.

A `REJECTED` verdict is sent back to the developer (resumed) **verbatim, never summarised**. The developer is forbidden from editing a green assertion on its own judgment, with two narrow exceptions: a behaviour the ticket removes (rewriting an absence test that can no longer fail inside the ticket's `Files`, proved by a break) and a Gate 2 rejection (scoped to exactly the assertions the verdict cites). Summarise the verdict and you've either widened that licence or destroyed it.

**Both gates run here, not inside the developer.** A subagent composes nothing, so the developer proves its own work — the project's `test:one` and `build`, then the CLI's `staged --skip-knip` form over the files it touched — and hands back that list. When the project configures [`@ladamczyk/vitest-stderr-digest` or `@ladamczyk/jest-stderr-digest`](./test.md#how-does-vitest-stderr-digest-gating-work), the developer also saves `baseline.json` from `test:one` on any existing specs in `Files` before making edits (or starts from an empty baseline when there are none) and compares its final `test:one` report against it with `scripts/stderr-new.mjs` — any new stderr entry blocks green and must be fixed or handed back (`blocker_category: convention`). Its own scoped run doesn't make Gate 1 redundant: `staged` writes no reports, so the digest and the retry budget that acts on it both live here. What it does is stop a whole dispatch-and-gate round being spent on a formatting finding.

**The attempt budget is three, shared across both gates.** An attempt is an attempt whichever gate consumed it — and so is a developer that stops on its `maxTurns: 200` cap and comes back partial, which is a hand-back, never something to resume — separate counters would allow six rounds before the tier moved, double the worst-case spend on a ticket whose first three rounds already said it was mis-rated.

### The commit passes `--no-verify` — and so does any push

Every ticket commits with `git commit --no-verify`, because the two gates **are** the verification, run over exactly this ticket's files a moment earlier. A project's `pre-commit` hook would re-run the same tools over the same diff — and if it runs the project's full check, it runs Knip, the one tool Gate 1 deliberately dropped, and blocks the commit on a finding that isn't true yet.

**The commit body quotes every `comments_removed` entry** — location, the comment verbatim, the reason. A comment that predates the ticket may be the only record of a decision, and once it leaves the code the commit is the only place left that holds it.

Nothing unscoped is skipped; it moves to the milestone gate, which already runs it. That's also why [`qoq-pr-manager`'s stacked PR pushes](#how-do-stacked-pull-requests-work-during-execute) (and any manual push after a green milestone gate) carry `--no-verify` too rather than paying for that suite a second time.

### On `done`: tick the criteria with their evidence

Gate 2's `APPROVED` comes back with the **criterion → assertion mapping** it had to build to reach that verdict. Each acceptance criterion is ticked in the plan with its `spec/file.ts::test name` beside it, **from that mapping** — never from a reading of the diff, which is the reading the gate exists to replace. Without it, a delivered plan reads identically to an undelivered one. The developer's `advisories` go on the ticket's **Advisories** line.

## Report the outcome back

The moment a ticket reaches `done` or `blocked`, the estimator is told how its call turned out — this is the only place in the system that knows, and a plan approved next week is estimated from it:

```bash
node <skill>/scripts/estimate.mjs --record --tags <the ticket's tags> \
  --stack <the ticket's stack> --tier <the tier the plan assigned> \
  --outcome success|failure --attempts <n> \
  --attribution as-estimated|scope-expansion --summary "<the ticket title>"
```

Tags and stack come from the ticket's **Estimate** field verbatim, the tier from its **Agent tier** — and on an escalated ticket that still means the tier the **plan** assigned, because the rung that was picked is the thing that turned out to be wrong.

**`--outcome` is about delivery, not about how hard it was.** `success` is still `success` if it took three rounds and an escalation to get there — the attempt count already says the tier was mis-picked, and that's a tier problem with a tier-shaped fix. `failure` means the ticket ended `blocked`: nothing delivered it, at any tier the ladder could reach, which is the ticket being wrong rather than the model and the only thing that makes the estimator recommend a split. Filing a hard-won `done` as a failure tells the next plan to decompose a ticket that was fine.

**The attribution is a judgement call, and it's the whole reason the signal is worth anything.** Two very different things make a ticket take three attempts:

- `as-estimated` — the ticket was what the plan said it was, so the estimate is graded on it. It's the value for a clean first-try `done` too: it counts as a miss only on `failure` or after more attempts than the budget.
- `scope-expansion` — the developer found work nobody knew was there: a migration nothing mentioned, a broken assumption upstream. The ticket that got built isn't the ticket that got estimated, so it's counted separately and never touches the mean.

When it's genuinely both, it's called `scope-expansion`: a false miss quietly degrades every future estimate for that combination, while a missed one costs a single data point.

## Escalation

Three attempts spent across both gates, or a `model` handoff at any attempt, exhausts the ticket at that tier; a `plan` handoff never gets here, and neither does a ticket with an **`Attempt cap`** that spends it (a spent cap takes the `plan` path and asks you whether to re-scope instead of escalating tiers). It's dispatched fresh **one tier up** (a resumed agent keeps its model) with the last return pasted in whole — its `blocker` verbatim on a handoff — plus the last digest or verdict, and the escalation is recorded on the ticket even when the escalated run passes: it's how a resume knows not to retry the tier that already failed, and how you see which tickets were mis-rated.

**When is a red suite `flaky` vs a regression?** A red suite counts as `flaky` only once the same code has also passed; a hand-back or `Log` line calling it flaky without a prior pass is re-categorised. Red twice on the same code is treated as a regression, not retried: before the next dispatch, `execute` bisects with the suite that went red from the commit this milestone started from to `HEAD` in a scratch clone (`git clone <project> <os tmpdir>/qoq-bisect/<plan>`) — so uncommitted ticket files stay untouched and nothing remains registered in the repo. It installs from the lockfile first (and again at any commit that changes it, plus `build` when the suite needs it), proves the start commit green there before testing any other commit (stopping if the clone itself cannot run the suite, e.g. missing an untracked env file), and includes the first bad commit in the digest.

At the top rung there's nowhere to escalate to. The ticket is marked `blocked` and the report comes to you — usually one of two things, and the report generally says which: the ticket is bad, or the session's own model is too small for it.

## The milestone gate

When every ticket in a milestone is `done` or `blocked`:

1. [`refactor --decisions auto`](./refactor.md#--decisions-auto) over the union of every ticket's files — computed from the milestone's ticket commits in git by `node <skill>/scripts/ticket-brief.mjs .qoq/plans/<plan>/ --union` — running the whole refactor procedure (its green base and assessments 1–3 in `qoq-refactorer`, then `qoq-designer` for the fourth, applied by `qoq-refactorer` resumed), not a reading of the files: a lead that reads the union itself and calls it clean has skipped the gate. Nobody is watching, so the safe tier is applied and everything shape-changing comes back as an advisory. The specs are in that union, so cross-ticket spec problems (duplicated setup across four tickets, one boundary mocked three ways) are already assessments 2–4's job (JSCPD skips spec files by default) — no third gate is needed here.
2. The project's **full** build and test suite from `.claude/rules/qoq-scripts.md` — not the scoped variants a ticket gate uses. When [`@ladamczyk/vitest-stderr-digest` or `@ladamczyk/jest-stderr-digest`](./test.md#how-does-vitest-stderr-digest-gating-work) is configured, one full-suite run before the milestone's first ticket writes `baseline-m<N>.json` in the plan directory (reused on resume so a coverage-folder wipe never clears it), and step 2 compares the full-suite report against it with `scripts/stderr-new.mjs --accepted`: any `NEW` entry is red, while `ACCEPTED` baseline entries are accepted without asking and recorded on **Gate evidence**. When the milestone's **Scenarios** include browser journeys and the project has a browser-suite script, `execute` runs it on the starting commit before ticket 1 and saves any pre-existing failing test names to `browser-baseline-m<N>.txt` in the plan directory (reused on resume); at the milestone gate, failures already on that list go on **Gate evidence**, any other failure is red, and a run that executes zero tests is never a pass.

**This is where Knip runs, in full, and it's the first moment its answer is true.** The refactor's green base is a plain `fix` over the union — no `--skip-knip`, because every ticket that was going to consume an export now exists. What it reports here is real dead code: something a ticket built and nothing consumed, or an export stranded by a shape that changed halfway through. Deferring it costs one milestone of dead code sitting in an unreleased tree, and buys back every ticket that would otherwise have been sent round the loop to delete work it was told to write.

**Red** → the failure is written up as a new ticket: sized, rated, dispatched like any other. It isn't patched on this thread; the lead doesn't implement.

**Green** → **sheriff**, always: [`qoq-sheriff`](./sheriff.md#pipeline--from-execute) sweeps the milestone's combined diff for logic-level security problems, and its findings are routed, remediated or recorded before anything below runs. Then **review**, always: [`qoq-reviewer`](./review.md#the-milestone-review) reads the final diff, security fixes included, against the milestone's Goal, Contracts and criteria. Each can stop the run in two places (a question it can't proceed without, and a high-severity finding that needs your call); everything lesser becomes an advisory. Neither the sheriff nor the review has an off switch. When enabled in `qoq.config`, either or both run on [Antigravity (`agy`)](./index.md#how-does-experimental-antigravity-agy-delegation-work) with Claude Code as the cold fallback, and the milestone's `agy` sessions close when its gate passes or ends `blocked`.

Then **visual sign-off**, when the milestone's **`Visual sign-off`** isn't `no`: `execute` screenshots every page the milestone changed at each listed width (or asks you for screenshots of every changed page when no browser tool is available). For each `obvious` ticket, it judges the screenshots against the ticket's request and the mockup itself: a match with no overflow (`scrollWidth > innerWidth`), clipping, or overlap auto-passes and is not shown to you; a mismatch, layout break, or uncertain call moves the ticket to `review`, logged on the ticket (a ticket is never moved from `review` back to `obvious`). Only `review` tickets' pages are placed beside the mockup at the same width — or beside the ticket's request when **`Visual sign-off`** is `<widths>, no mockup` — and stopped for your yes. If no page is `review`, there is no stop. Each difference you reject becomes a new ticket (like a red suite), and both the auto-passed count and the verdict (`<n> pages auto-passed · approved <YYYY-MM-DD>` or `rejected → <ticket ids>`) go into **Gate evidence**.

Then **document**, when docs are on, then the **retro**, then **deliver**. [`qoq-scribe`](./document.md#plan-mode--from-executes-milestone-gate) runs in plan mode over the milestone — followed by `qoq-artist` when diagrams are on too — and its `docs(m<N>)` commit lands before the Outcome block is written, because the milestone file as the gate left it is its input. It never stops the run: a question or a finding becomes a **Docs advisory** in the Outcome block, walked through with you at the end of the run. Docs off → straight on.

The **retro** runs when any ticket in the milestone took more than one attempt, was escalated or ended `blocked`; otherwise there is no retro and no **Retro** line. `qoq-retro` reads the milestone file's `Log`s and returns lessons, which go into the milestone file as a `## Retro` section before the Outcome block is written. It never stops the run and changes nothing yet — see [The retro](#the-retro).

Then **deliver**. Nothing moves: the milestone file stays where it is.

1. Its **Outcome** block is written at the top of the milestone file, above **Scope**. Gate advisories go into it; one that never reaches the Outcome block is as lost as one never looked for.
2. The milestone's index row is set to `delivered <YYYY-MM-DD>`, with the **Delivered** sentence as its Summary.
3. Later milestone files' ticket **Context** is updated with anything this milestone established, while it's still in front of you. A later milestone's run reads only its own file, so a decision this one made reaches it here or not at all.
4. The plan files are committed on their own as `docs(plan): deliver M<N>` (with `--no-verify` like a ticket commit, and `--allow-empty` so the delivery commit still exists because `.qoq` is git-ignored), putting the delivery in git and marking the second clean boundary where the [compact offer](#how-does-execute-stay-light-on-context-during-long-runs) can fire.
5. [`publish`](#how-do-stacked-pull-requests-work-during-execute) the delivery through `qoq-pr-manager`, writing each returned PR URL onto its milestones' `**PR:**` lines (committed with the next delivery).

The milestone row goes `in-progress` when its first ticket dispatches, and the plan's status goes `complete` with the last row delivered.

**Record what the gates proved, not that they ran.** The Outcome block's **Gate evidence** field takes the refactor's verdict and the suite's result as reported, plus any `ACCEPTED` stderr-digest entries when the reporter is on, the sheriff's and the reviewer's verdicts (naming the engine per verdict when an `agy` role ran, e.g. `sheriff (agy): 0 high · review spec (agy): 2 medium · standards (agy): clean`, or `agy:ipc` on the IPC bridge transport), the visual sign-off auto-passes and verdict when applicable, and the retro's lesson count on the **Retro** line when it ran: "green" is a claim, `refactor clean, 412 passed / 0 failed` is evidence — and an Outcome block is read by people who can no longer see the run.

## How do stacked pull requests work during `execute`?

Stacked pull requests are **on by default**. While a plan runs, `execute` cuts delivered milestones into reviewable pull requests of about **1,000 changed lines** and pushes and opens them ready for review without asking per PR — never waiting for a merge before starting the next milestone. Set [`prLines`](../../configuration.md#general) in `qoq.config.*` to change the target line count, or `prLines: false` to keep everything on one local branch with no pushes.

```text
/qoq execute .qoq/plans/auth-refresh/ --base develop
```

```mermaid
flowchart TD
    SPB["base branch: header, else --base,<br/>else <b>ASK</b> · `plan/name` from it"]
    SPB --> SPPRE["<b>qoq-pr-manager preflight</b><br/>prLines · gh · gh-stack · auth · merge commits"]
    SPPRE -->|"off — prLines: false"| SPOFF(["one branch, no push"])
    SPPRE -->|"setup"| SPSET(["<b>ASK</b> to install / authorize<br/><i>no → branches only</i>"])
    SPSET -.-> SPPRE
    SPPRE -->|"ready · branches-only"| SPDEL["delivery commit"]
    SPDEL --> SPPUB["<b>qoq-pr-manager publish</b><br/>pr-slice.mjs cut — over prLines, or another repo waits?<br/><i>only after a Releasable milestone</i>"]
    SPPUB -->|"wait"| SPNEXT["next milestone, same branch"]
    SPPUB -->|"cut → plan/name-k, push,<br/>PR on the slice below, stack link,<br/>Blocked by / Unblocks across repos"| SPNEXT
    SPNEXT --> SPDEL
    SPNEXT -->|"signed off"| SPFINAL["publish --final → last PR"]
    SPFIX(["fix to an open slice,<br/>gated and committed there"]) -.-> SPUP["<b>propagate</b> — merge upward,<br/>push all. <i>no rebase, no force</i>"]

    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px
    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px

    class SPPRE,SPPUB,SPUP agent
    class SPSET,SPFIX user
```

**Requirements.** Opening and linking stacked PRs requires `gh` ≥ 2.90.0, the `gh-stack` extension ≥ 0.3.0 (`gh extension install github/gh-stack`), an authenticated `gh` session (`gh auth login`), an `origin` remote pointing at a GitHub repository, and **merge commits enabled** on that repository (`mergeCommitAllowed: true`).

**`qoq-pr-manager` owns all remote and slicing work.** Running on Sonnet and guarded by `scripts/agent-guard.mjs`, it writes PR bodies only into the system temp directory and runs only allowlisted git/`gh` commands — it never edits project files, rewrites history, force-pushes, deletes branches, or merges a PR. `execute` dispatches it in three modes:

- **`preflight`** (before ticket 1) — runs `node <skill>/scripts/pr-slice.mjs preflight`:
  - `off` (`prLines: false`) → no further `qoq-pr-manager` dispatches for this run.
  - `ready` → pushes and opens stacked PRs automatically after qualifying deliveries.
  - `branches-only: <why>` (for example, no `origin` remote, an unreadable config that could be hiding `prLines: false`, a non-GitHub remote, or a repo that forbids merge commits) → cuts local `<branch>-<k>` slice branches and pushes nothing.
  - `setup: <what>` (missing/old `gh`, missing/old `gh-stack`, or unauthenticated `gh`) → asks you once to install, upgrade, or authorize it (on a cross-repo feature plan the question goes to the chief of staff), then runs `preflight` again. Declining switches the run to `branches-only`.
- **`publish`** (after every `docs(plan): deliver M<N>` commit, and with `--final` after end-of-plan sign-off) — runs `node <skill>/scripts/pr-slice.mjs cut <plan dir>` (plus `--final` at sign-off):

  ```bash
  node <skill>/scripts/pr-slice.mjs cut .qoq/plans/auth-refresh/
  ```

  ```text
  base develop
  cut plan/auth-refresh-1 3a1f9c2b M1 620
  wait 540/1000
  stack plan/auth-refresh-1
  ```

  - **Slicing rules.** Line counts come from `git diff --numstat` excluding `.qoq/`, `plans/`, lockfiles (`package-lock.json`, `npm-shrinkwrap.json`, `yarn.lock`, `pnpm-lock.yaml`, `bun.lock`, `bun.lockb`), snapshots (`*.snap`, `__snapshots__`), and `linguist-generated` files. Cuts happen **only at whole delivered milestones** marked `**Releasable:** yes` (see [`plan`](./plan.md#how-to-slice)). Once cumulative changed lines pass `prLines`, the script cuts backward at the latest earlier releasable delivery that fits (or the earliest releasable one, tagged `oversized`, when a single slice exceeds `prLines`) — needing no upfront size estimate, at the cost of a PR opening one milestone after it filled. In a [cross-repo feature](../qoq-fullstack.md#how-do-stacked-pull-requests-work-across-repos), a releasable milestone another repo depends on is cut immediately regardless of size so that repo has a PR URL to reference. With `--final`, whatever remains opens as the plan branch itself (`top`).
  - **Pushing, opening, and linking.** Each cut creates `<branch>-1`, `<branch>-2`, … at its delivery commit. In `ready` mode, `qoq-pr-manager` pushes every branch with an open or missing PR (plus `<base>` if `origin/<base>` does not exist yet) via `git push --no-verify -u origin <branch>…`, opens each missing PR bottom-first targeting the slice below (or `<base>` for the bottom slice or any slice whose parent PR is already merged), links two or more open PRs with `gh stack link --open <branch>…` (adding `--base <base>` when `<base>` isn't the default branch), and adds `Blocked by <where> — merge that first` and `Unblocks <url>` lines for cross-repo dependencies. A rejected push is returned verbatim and never forced.
  - **Title and body.** Titles follow the repo's commit convention, end with `(<k>/<known so far>)`, and omit backticks. Bodies follow `mattpocock-skills:pr`'s template using only each slice's Outcome blocks and `git diff --stat`: **Summary**, verbatim **Gate evidence**, **Merge Danger**, `Stacked on #<n>`, any `Blocked by` lines, and open advisories. Each returned URL is written onto its milestones' `**PR:**` lines and committed with the next delivery.

- **`propagate`** (after a fix on an open slice) — `execute` switches to that slice branch, fixes and gates the change like a ticket, commits, switches back, and dispatches `qoq-pr-manager` in `propagate` mode. It merges upward one slice at a time (`git merge --no-ff --no-verify <lower>`) up to the plan branch and pushes every updated branch without `--force`. It never rebases or amends, keeping the plan's recorded commit hashes intact; a merge conflict runs `git merge --abort` and returns the conflicting files. A fix to an already-merged slice goes directly on the plan branch.

**Merging stays yours.** Merge the stack bottom-first with merge commits so GitHub retargets each next PR onto `<base>`.

## How does `execute` stay light on context during long runs?

**The plan files are the run's whole state, and context is only a cache.** A multi-milestone plan outlives the context window it starts in, so `execute` relies on scripts, lean subagent returns, and two Claude Code plugin hooks (wired on the `qoq` entry in `.claude-plugin/marketplace.json` — not `hooks/hooks.json`, so `qoq-fullstack` users don't get duplicate notes — running `scripts/compact-hook.mjs`) so compaction anywhere loses no progress:

- **Ticket briefs without growing Logs (`scripts/ticket-brief.mjs`).** Before each ticket, `ticket-brief.mjs` prints the next milestone, ticket statuses, the next ticket's spec verbatim, and the milestone's `Contracts` — never `Log` or `Execution` blocks. At the milestone gate, `--union` derives the refactor scope directly from git commits (`git show --name-only`), which survives compaction and reflects the files actually changed:

  ```bash
  node <skill>/scripts/ticket-brief.mjs .qoq/plans/auth-refresh/
  ```

  ```text
  milestone M2 Token rotation (in-progress) — .qoq/plans/auth-refresh/m2-token-rotation.md
    2.1 done Issue refresh tokens
    2.2 todo Revoke on reuse

  next: ticket 2.2
  ...
  ```

- **Recovery after compaction (`SessionStart`, `matcher: "compact"`).** Whenever a session compacts while a plan under `.qoq/plans/` has `Plan status: in-progress`, no progress is lost because the plan files hold the state, though compaction drops rules past `SKILL.md`'s first 5,000 tokens. `SKILL.md` puts its standing and agent rules first, and `compact-hook.mjs compact` points the session straight back to read `SKILL.md` (skipping Entry) and `references/execute.md`, then run `ticket-brief.mjs`, so it resumes from disk identically to a fresh run.
- **Boundary `/compact` offer (`PostToolUse`, `matcher: "Bash"`).** After a `git commit` (a ticket commit or `docs(plan): deliver M<N>`), `compact-hook.mjs commit` checks the last assistant turn's token usage against the auto-compact window: `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, else a saved `/autocompact` or `autoCompactWindow` value from `.claude/settings.local.json`, `.claude/settings.json`, or `~/.claude/settings.json` (capped at the model's context; the `--autocompact` launch flag is invisible to hooks), else 400K for native-1M Claude models, else 200K. At **70% or higher**, `execute` asks you once: run `/compact` now (then `/qoq execute <plan>` resumes from the files) or carry on. On carry on, it doesn't ask again until the next milestone is delivered; on a cross-repo feature plan the question goes to the chief of staff. The offer never fires mid-ticket or mid-gate, where compaction would drop a return or digest in flight. Both hooks stay silent when no plan is `in-progress`.

## Setup

**`tdd` comes first — the base every spec in this run is written against.** Is it in the session's available-skills list, under any name? Not there → the run **stops**, even if its files are on disk: a disabled plugin stays in the cache, and the list is the only thing that knows it's off. The developer and test-reviewer list `tdd` in their `skills:` frontmatter, so Claude Code preloads it into them — but an agent whose `skills:` entry doesn't resolve starts without it and says nothing, which is why the check can't be skipped. It isn't invoked on this thread: loaded here, it would pull the lead into writing the specs itself instead of dispatching. The stop has no proceed-without — it normally arrives with qoq as a plugin dependency; install it with `/plugin install mattpocock-skills`, then run `execute` again.

When installed through the plugin marketplace, `qoq-test-advisor`, `qoq-developer`, `qoq-test-reviewer`, `qoq-sheriff`, `qoq-reviewer`, `qoq-retro`, and `qoq-pr-manager` are registered as `qoq:<name>`. On a manual install without the plugin, each falls back to `general-purpose` at the role's model, told to read `<skill>/agents/<name>.md` and follow its tool limits and `skills:` (invoking `tdd` via the Skill tool when preloading isn't available).

**Docs are experimental and off by default.** They're on only with `--docs`, or when `qoq.config.*` sets `future: { unstable_skill_docs: true }` — decided once here and stated in the run's opening line. **The sheriff** isn't a switch: it runs at every milestone gate, whether or not docs are on, and on every `Security sweep: ticket`. **The review** isn't a switch either: it runs at the milestone gate after the sheriff, and again once at the end of the plan, ending in a [sign-off](./review.md#the-end-of-plan-pass-and-the-sign-off). **On `agy`** is experimental and **config-only** — `execute` takes no `--agy` flag: its test advisor, sweeps, and reviews follow `future.unstable_skill_agy_test_advisor`, `future.unstable_skill_agy_sheriff`, `future.unstable_skill_agy_review`, and `future.unstable_skill_agy_transport` (`'acp'` default, `'ipc'` opt-out) from `qoq.config`, stated in the opening line and held for the whole run. **The retro** is always on too, but only has something to say after a retry (or a user-rejected delivery before a `replan`). **Diagrams** are the same kind of switch — `--diagrams`, or `future.unstable_skill_diagrams: true` — and need docs on to do anything in `execute`.

When the last milestone is delivered, the order is: the [final retro](#the-final-retro), when any milestone had one; the end-of-plan review and its gap decisions; the advisory walkthrough of every milestone's Refactor, Docs, Security and Review advisories; the sign-off; and then [`publish` with `--final`](#how-do-stacked-pull-requests-work-during-execute) to open the final pull request on the plan branch. Refactor advisories are the milestone gate's judgement-tier findings: with no refactor beat in the ticket, they're the only place a shape problem in delivered code reaches you, so they're walked through even on a run with every experimental flag off.

## The retro

`execute`'s own learning step, always on. A milestone where every ticket landed first try has nothing to teach and gets no retro; one where any agent needed a second attempt does, because each retry is the plan, the project or the skill being wrong in a way the next run will repeat unless something changes.

**Failure reasons.** A retro reads only what the `Log` holds, so every failure line has three parts: `<gate or agent> FAIL — <category> — <evidence>`, e.g. `qoq fix FAIL — convention — no-restricted-imports src/api.ts:12`. The gate or agent is `qoq fix`, `test` (for a test suite), `qoq-test-reviewer`, `qoq-sheriff`, `qoq-developer`, or `user` (for a delivery you rejected, logged by [`replan`](./replan.md)); when Antigravity ran the agent, it is written `<agent>@agy` on the default ACP transport or `<agent>@agy:ipc` on the IPC bridge transport (and retro lessons keep the tag when quoting it). The orchestrator picks the category for a gate failure; the developer picks its own on a handoff (`blocker_category` in its return block). A ticket that contradicts itself is logged as `qoq-developer FAIL — misread-spec — "<sentence A>" vs "<sentence B>"` and filed by the retro as `planning · ticket-context` rather than against the developer. A handoff without a `blocker` and a `blocker_category` is sent back once for both, which costs no attempt, since nothing was tested. A `maxTurns` stop is logged as `budget`.

| Category          | The attempt failed because                                                         |
| ----------------- | ---------------------------------------------------------------------------------- |
| `misread-spec`    | a criterion or Contract was understood differently from how the plan meant it      |
| `missing-context` | the ticket's Context lacked something the work needed, found by reading the repo   |
| `wrong-files`     | the work needed a file the **Files** list didn't name, or named one it didn't need |
| `contract`        | the milestone's Contract was wrong or couldn't be asserted                         |
| `convention`      | a lint, format or house-style rule the developer didn't follow                     |
| `test-integrity`  | a spec that asserted nothing real, which is what most `REJECTED` verdicts are      |
| `regression`      | the change broke working behaviour, or is wrong in a way its specs missed          |
| `no-evidence`     | a criterion with no spec and no captured evidence at all                           |
| `tool-error`      | a tool or command crashed, hung or wasn't installed — not a finding about the code |
| `flaky`           | the same code passed and failed on different runs                                  |
| `budget`          | turns or attempts ran out with none of the above as the cause                      |

`regression` captures a fault in the code itself — a full-suite failure in a spec outside the ticket's files, or a bug a reviewer found that the specs missed (`wrong-files` is for an intended change whose spec only needed updating; `test-integrity` is for a spec asserting nothing real).

**The milestone retro.** After the document step and before delivery, a cold `qoq-retro` reads the milestone file, the gate advisories and the project's steering files, and returns lessons that go into the milestone file as `## Retro`. The count per kind goes on the Outcome block's **Retro** line. Nothing changes mid-run: a fix applied now would rest on one milestone.

**Three kinds of lesson**, one cause per line, stating **what happened** before the concrete change it proposes and quoting the `Log` line it rests on (`- L<n> · <kind> · <category> · <coverage> — <what happened> — from <ticket> attempt <n>: <Log line> → <change>`). For `planning` and `skill` lessons, `coverage` says whether a skill rule already covered it (`missing`, `unclear <file#heading>`, `ignored <file#heading>`, or `broken scripts/<name>`):

- **`code`** — about this project's code, config or how it's meant to be read (categories: `navigation`, `automated-check`, `coding-standard`, `steering`, `tool-economy`, `information-access`; no `coverage` field). A mechanical one becomes a ticket that adds a deterministic check — a lint rule, a hook or a CI step — rather than a rule in prose; a judgement one becomes a ticket that writes it into the project's docs. Code lessons never leave the machine.
- **`planning`** — the plan was wrong, not the code (`decomposition`, `ticket-context`, `contract`, `estimate`). Tier mis-rating is not a lesson: the estimator already grades it from the attempts.
- **`skill`** — about qoq itself, such as an agent brief that steered the developer wrong or a gate that caught nothing. A follow-up milestone can't fix the plugin, so these are recorded for the next plan to work around and reported as upstream findings.

### The final retro

The first beat once the last milestone is delivered, and only if a milestone had a Retro. `qoq-retro` merges lessons only when both the cause and the coverage rule are the same (never bundling distinct causes), ranking them by how many milestones they recur in and tagging `(seen in M1, M3)`; with only one retried milestone there is nothing to merge, so its lessons are the summary. The summary is written into `index.md` as `## Retro`, whatever the answers.

Planning and skill lessons need no approval and are recorded at once. **Code lessons are the one question**, asked only when there are any and the plan has no `Feature` line: add a follow-up milestone for them? On a yes, one milestone `m<N>-follow-up-retro-lessons.md` (marked **Follow-up of:** retro) is appended to the same plan, decomposed with [`plan`](./plan.md)'s breakdown rules, shown for approval and run before anything else. It gets its own retro but **never a follow-up of its own**, so a run that keeps finding something still ends. A plan with a `Feature` line gets no follow-up; its code lessons go to the chief of staff as a report.

### Recording and sending

- **Planning and skill lessons → the estimator**, locally (`estimate.mjs --lesson`). [`plan`](./plan.md) reads them back for the architect and for every ticket's estimate, so a past plan's mistake is applied to the next plan's tickets.
- **Planning and skill lessons → the learning sink**, only with consent (`learn.mjs`). Each call sends the anonymized incident (`--incident`), proposed change (`--text`), gate, failure category, total attempts, coverage (and `--rule <file#heading or script>`, validated against the skill's files on disk — exit `2` if not found), `Planned with` version, and milestone count (`--seen`). The consent is asked once, ever, is stored as [`learning`](../../configuration.md#general) in `qoq.config.*` (shared with [experimental feature problem reports](./index.md#experimental-switches)), and is separate from `stats`, which promises a count and nothing more. Both sentences are rewritten first so they name no path, identifier, package, project, or line of code (exit `3` refuses detected project detail), and the summary lists the exact record sent.
- **Code lessons** are never sent.

Commands come from the project's `.claude/rules/qoq-scripts.md` (with the plan's **Commands** header as a convenience copy for a session that has one and not the other).
