---
sidebar_position: 4
sidebar_label: plan
title: /qoq plan spec decomposition, contracts, and tickets
description: How /qoq plan turns a spec into releasable milestones and assertable tickets via grilling, domain docs, qoq-architect contracts, estimation, and --agy.
keywords:
  - qoq plan
  - Claude Code planning skill
  - qoq-architect
  - spec to tickets
  - AI quality gate
  - Antigravity agy plan
  - staged domain docs
  - releasable milestones
---

# `plan` — requirements in, an approved plan directory out

Decompose a spec, PRD, or rough description into milestones and tickets that a cold subagent can pick up and [`execute`](./execute.md) can deliver. The plan directory is the whole handoff — it's what lets tomorrow's session resume work this one started, so its shape is fixed by a template — an `index.md` plus one `m<N>-<slug>.md` per milestone — rather than improvised: an orchestrator resuming a plan relies on "Status" and "Definition of done" meaning the same thing in every ticket it's ever handed.

**Three phases, in order.** Scope settles _what_, design settles _how_, breakdown settles _who does which piece_. Each one's output is the next one's input, and running them out of order is how a plan ends up with acceptance criteria nobody can trace to a requirement.

```mermaid
flowchart TD
    REQ["requirements — spec, PRD,<br/>or a rough description<br/><i>(read the file itself, never a paraphrase)</i>"]
    REQ --> SMALL{"one ticket's<br/>worth of work?"}
    SMALL -->|yes| PSTOP(["<b>stop</b> — no plan.<br/>straight to the code —<br/>the gate alone is the bar"])
    SMALL -->|no| GCHK{"<b>grilling</b><br/>installed?"}

    subgraph P1["Phase 1 — Scope"]
        direction TB
        GCHK -->|no| GASK(["<b>ASK THE USER</b><br/>install and re-run,<br/>or decompose as written?"])
        GASK -.-> GRILL
        GCHK -->|yes| GRILL["invoke <b>grilling</b> with the requirements<br/><b>+ everything already settled</b><br/><i>rounds of questions over the frontier,<br/>until nothing is silently assumed</i>"]
        GRILL --> SCEN["write the milestone <b>Scenarios</b> —<br/><b>Given</b> … <b>When</b> … <b>Then</b> prose,<br/>from what the grill settled.<br/><i>more than ~6 = milestone too big</i>"]
    end

    SCEN --> PEXP

    subgraph P2["Phase 2 — Design"]
        direction TB
        PEXP["dispatch <b>Explore</b> (read-only · or <b>agy</b> with --agy)<br/>which files look like the work ·<br/>surrounding patterns · local test conventions<br/><i>Explore locates, the architect audits</i>"]
        PEXP --> PMOCK{"Visual sign-off<br/>names a mockup?"}
        PMOCK -->|yes| PREND["render mockup at judged widths<br/><i>overflow/clip/overlap → user Unknowns</i>"]
        PMOCK -->|no| ASKIP
        PREND --> ASKIP{"single module,<br/>no new shape,<br/>no new dependency?<br/><i>every clause, or any doubt</i>"}
        ASKIP -->|"all hold"| ANONE["skip the architect —<br/><b>Contracts: none</b><br/><i>reported at approval</i>"]
        ASKIP -->|"otherwise"| ARCH["dispatch <b>qoq-architect</b> (or <b>agy</b> with --agy)<br/>(Opus, once per plan)<br/>carries: requirements · <b>Scenarios</b> ·<br/>Explore's findings"]
        ARCH --> AOUT["returns <b>Contracts · Integration<br/>surface · Risks · Unknowns</b><br/><i>never edits, never guesses a contract</i>"]
        AOUT --> AUNK{"Unknowns or<br/>mockup breaks?"}
        AUNK -->|yes| AASK(["<b>ASK THE USER</b> — here, before<br/>decomposing. an invented contract<br/>reads exactly like a real one"])
        AASK -.-> ARCH
    end

    AUNK -->|no| PDEC
    ANONE --> PDEC

    subgraph P3["Phase 3 — Breakdown"]
        direction TB
        PDEC["<b>decompose</b> — per ticket:<br/>size XS/S/M <i>(never bigger)</i> · Files from search<br/>complexity → agent tier · Attempt cap if needed<br/>Context that stands alone (CSS quoted if UI)<br/>Visual check: obvious / review <i>(under visual sign-off)</i><br/><b>one-spec criteria, verified at plan time</b>"]
        PDEC --> PEST["<b>estimate.mjs</b> — tag the ticket,<br/>name the stack, ask what this<br/>project actually recorded last time"]
        PEST -->|"exit 1"| PESC["<b>escalate</b> — take the dearer tier,<br/>flag it for approval"]
        PEST -->|"exit 2"| PSPLIT2["<b>split</b> — tickets of this shape<br/>keep ending up blocked"]
        PSPLIT2 --> PDEC
        PESC --> PREV
        PEST -->|"exit 0"| PREV["<b>self-review</b> — the definition-of-ready gate:<br/>coverage · no placeholders · Files from search ·<br/>shaped &amp; verified criteria · standalone Context"]
    end

    PREV --> PSAVE["save → ./.qoq/plans/YYYY-MM-DD-[feature]/<br/>index.md + one file per milestone<br/><b>Plan status: draft</b>"]
    PSAVE --> PAPPR(["<b>ASK THE USER</b> — approve.<br/>surfaced: new deps · model ceiling ·<br/>moved tiers · Visual check tags ·<br/>unverified premises · staged glossary/ADRs ·<br/>agy engines · what was skipped"])
    PAPPR -.->|"changes"| PDEC
    PAPPR -.->|"approved"| PMARK["<b>Plan status: approved</b><br/>+ Commands header (from project)<br/>+ Engines header (when agy was on)"]
    PMARK --> PEXPORT{"--tool<br/>local?"}
    PEXPORT -->|"jira / linear / trello"| PRAISE(["<b>ASK AGAIN</b> — raise the items now?<br/><i>an outward-facing write gets its<br/>own confirmation</i>"])
    PRAISE -.-> PHAND
    PEXPORT -->|local| PHAND["offer <b>qoq execute</b> —<br/>run it on a yes,<br/>dispatch nothing from here"]

    classDef user fill:#06b6d422,stroke:#0891b2,stroke-width:2px
    classDef skill fill:#ef44441f,stroke:#ef4444,stroke-width:2px
    classDef agent fill:#8b5cf61f,stroke:#8b5cf6,stroke-width:2px

    class PAPPR,GASK,AASK,PRAISE user
    class PHAND,GRILL skill
    class PEXP,ARCH agent
```

## When not to write a plan

- **One ticket's worth of work** doesn't get a plan. Go straight to the code; the gate alone is the bar. The dispatch machinery costs more than it saves below that size, and a one-ticket plan is ceremony that has to be maintained.
- **Two independent subsystems** don't get one plan either — that's two plans. A plan with two unrelated halves can never be milestone-ordered sensibly, and half of it blocks on the other half for no reason. That stop lives in Phase 3 rather than here, because the grill is usually what surfaces it: "these are two unrelated things" is a conclusion a round of questions reaches, not a property visible in the requirements as handed over.

If the requirements are a file, the file gets read. A paraphrase in the conversation has already lost the detail that turns into an acceptance criterion, and that loss is invisible until a ticket is being implemented.

## Phase 1 — the requirements get sharpened first

Requirements arrive vaguer than they look, and every gap left in them becomes a ticket whose acceptance criteria somebody invented. `grilling` closes those gaps while closing them is still cheap: rounds of questions over the whole frontier, you answering, until nothing is silently assumed.

It's checked **after** the one-ticket stop and **before** Phase 2 — the stop is one cheap read, and there's no point asking you to install an interview for work that turns out not to need a plan at all. Everything after it is the opposite: `Explore`, the architect, the decomposition and the estimator all read the requirements, so a gap still open when they start is a gap each of them reasons from.

- It invokes **`grilling`**, not `grill-me` — the latter is your front door to the same interview and can't be called from a skill, so looking for it would report it missing on a machine where it's installed.
- **It's handed what's already settled**, not just the requirements file. The grill's rounds open on the frontier, so a precise spec produces one short round rather than a re-ask of its own contents. Deciding for you that your spec has no gaps is what costs.
- **It leaves nothing behind but the conversation** — beyond what `domain-modeling` staged (below), which is vocabulary and decisions, not the plan. So everything it settled has to land in the plan during decomposition, and **Requirements source** notes that the requirements were grilled.
- **Work that produces UI adds three questions**, put through `grilling` or asked directly: is there an approved mockup (none means screenshots are judged against each ticket's request), at which widths will its pages be judged (e.g. `375, 768, 1280px`), and does each milestone's sign-off need a visual approval step (screenshots beside the mockup or the request)? Each answer lands in that milestone's **`Visual sign-off`** field (`no`, `<mockup path> at <widths>`, or `<widths>, no mockup`).
- **`domain-modeling` runs alongside it.** It's resolved from the same available-skills list and invoked just before `grilling`, so its discipline runs during the interview: a term that conflicts with the root `GLOSSARY.md` or `docs/adr/` is called out, a fuzzy one gets a canonical name, and each term and decision is written down the moment it crystallises — **staged inside the plan directory**, not in the repo root: terms go into `.qoq/plans/<plan>/glossary.md` and decisions into `.qoq/plans/<plan>/adr/<slug>.md`, unnumbered. Staging keeps the root clean when a plan runs days later or never; [`execute`](./execute.md#domain-docs) merges the terms and numbers the ADRs in their own `docs:` commit before ticket 1 starts. They are still **yours**, not `qoq-scribe`'s: each staged file is listed in the approval summary, noting that it lands when `execute` starts. Missing, or the grill skipped → no `domain-modeling` either, and it goes on the approval's skipped list rather than being asked about again.

Missing → it asks once, with install-and-re-run recommended and "decompose what's written" a real option that gets taken at your word and reported in the approval summary.

### Then the Scenarios

Phase 1's artifact is the milestone **`Scenarios`** field: the journeys this milestone has to make true, in your language, as `**Given** … **When** … **Then** …` prose. They're the settled requirements restated as observable journeys — not a fresh invention alongside them.

> A **criterion** is one ticket's assertion — _"a 6th request inside 60s returns 429"_. A **scenario** spans tickets — _"**Given** a signed-in user who has just hit the limit, **When** they retry after the window, **Then** the request succeeds and the counter has reset"_.

Nothing else in the plan holds the second, and a milestone's whole claim is that it's independently shippable — which is a statement about journeys rather than about assertions. They earn their place twice downstream: the architect consumes them, because a journey constrains a contract, and Phase 3 derives acceptance criteria from them. **More than about six per milestone means the milestone is too big.**

Prose, not Gherkin: the consumer is a model and needs no formal grammar, while real Gherkin invites somebody to point Cucumber at a plan.

## Phase 2 — `Explore` locates, the architect audits

`Explore` is one read-only subagent answering the questions project rules don't hold: which files look like the work, what patterns the surrounding code already uses, what the test conventions look like in the area being changed. That's high-volume reading with no business in the planning context. It's never asked for the build and test commands — the project already states those in `.claude/rules/qoq-scripts.md`, and asking twice is how two answers appear.

### Rendering a UI mockup at the judged widths

When a milestone's **Visual sign-off** names a mockup, the main thread opens each mockup page at each judged width before the architect is dispatched, using whatever browser tool the session has, and inspects every render. Any page that overflows (`document.documentElement.scrollWidth > innerWidth`), clips, or overlaps at a width goes to you alongside the architect's **Unknowns** — never into a ticket, because a ticket ported faithfully from a broken mockup ships the break and gets rejected at the visual gate. If no browser tool is available, it asks you for screenshots at those widths; if declined, the render is skipped and reported at approval.

### Dispatching `qoq-architect`

**`qoq-architect` runs once per plan**, after `Explore` and before any decomposition, pinned to **Opus** (`effort: high`) so a plan started on a cheaper session still gets a full design — a design error propagates into every ticket that inherits the contract. Its dispatch carries the requirements, what the grill settled, the **`Scenarios`** verbatim — journeys are _what_ and contracts are _how_, and that's the order — and `Explore`'s findings. It designs with `codebase-design`'s vocabulary, preloaded by its `skills:` frontmatter; a return opening `codebase-design: not loaded` means the plugin is missing or off, and goes on the approval's skipped list. It cites code strictly as repo-relative `path:line` (never absolute paths, which would break ticket `Context` on other machines), notes a competing choice as `Rejected: <option> — <why>`, pairs any speed, scale, or availability promise with a measurable numeric target and baseline (or raises an Unknown), flags any Contract premise it cannot check from the repo as a **Risk** marked **unverified**, and runs a two-pass self-check before returning without editing anything:

- **Verify every written Contract** against the requirements and Scenarios (down to optional fields and return values, and where each write method reads any exact ID it returns), today's types and existing specs (including broken fixtures in the surface), **real values** read from the route handler, installed dependency, or a repo sample (anything unreadable becomes a **Risk** marked **unverified**), every value of a closed set (union, enum, or status), which milestone first imports each export, and what any delete or overwrite path can match. An uncovered case or a settled decision that cannot work comes back as an **Unknown** with a recommendation, with the Contract marked **open** until you decide. The main thread runs the same check on any Contract it writes or edits itself.
- **Look for missing Contracts and design flaws** across what the work calls, writes, or ships — **failure** (what the caller gets for each failure class on reads and writes, what is left half-done, and which saved fields a resumable flow trusts on rerun), **concurrency** (races, retries, late callbacks, keeping a check and the write relying on it in one transaction), **security** (who may call it, which input it trusts, what attacker-controlled input could hide, exhaust, or reveal, and what marker readers get when content is removed or cut), **rollout** (preconditions and rollback), and **visibility** (how anyone learns it broke) — and test its own design for **magic**, **tight coupling**, and **god objects**. Each gap becomes a Contract, Risk, or Unknown; nothing is printed for the rest.

It returns four sections:

| Returns                 | Lands in                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| **Contracts**           | the **milestone's** `Contracts` field, passed verbatim into every dispatch and into the test-review gate |
| **Integration surface** | the relevant tickets' **Context** — the anti-scope-expansion payload                                     |
| **Risks**               | tickets' **Context**, and they feed **sizing** in Phase 3                                                |
| **Unknowns**            | questions asked **here, on this thread** (alongside any broken mockup renders), before decomposing       |

Under `--decisions auto` nobody answers the Unknowns. Each one goes into the approval summary and into the **Context** of the ticket it would change — never into a new section of the plan: `index.md` holds the template's sections and nothing else, because an open question parked in the index is one no dispatch ever carries, and it stays there after it's answered.

It exists because nothing else in the pipeline reads deeply enough at plan time to find what will break — and `execute` already files that failure by name: `scope-expansion`, _the developer found work nobody knew was there._

**It's skipped under one condition, and every clause has to hold**: the work lands inside a single existing module, invents no data shape, payload or persisted field, and adds no dependency. That's the plan whose design output would have been three short "none"s. A boundary crossed, a shape invented, a dependency proposed — **or any doubt about which of those is true** — dispatches it. A skipped architect is reported at approval, because it changes how hard you should read a `Contracts: none`.

### Running `Explore` and `qoq-architect` on Antigravity (`agy`) — experimental

Pass `--agy` on `/qoq plan` (or set `future.unstable_skill_agy_explore: true` and/or `future.unstable_skill_agy_architect: true` in `qoq.config`) to delegate Phase 2 roles to [Antigravity (`agy`)](./index.md#how-does-experimental-antigravity-agy-delegation-work):

```text
/qoq plan docs/spec.md --agy
```

- **`explore` on `agy`**: runs on `gemini-helium-high` and returns a YAML **context pack** (`located` entries with `path`, `range`, `why`, and a verbatim `excerpt`, plus `conventions` and `tests`). `agy-validate.mjs --cwd <repo>` verifies every excerpt verbatim against its file at its range. On `use`, the main thread reads the pack without re-opening any file it names and passes it verbatim to the architect; any other verdict falls back cold to the native `Explore` subagent.
- **`architect` on `agy`**: runs `qoq-architect` directly on `agy` (`gemini-4-neon-high`, reading `agents/qoq-architect.md` with `codebase-design` linked from Claude Code's installed plugins into `~/.gemini/antigravity-cli/skills` and verified loaded from `agy`'s transcript — a missing read triggers one `SKILL_NOT_LOADED` follow-up before falling back to Claude, and any stale user copy is reported without overwriting). On `use`, its four sections become the plan's design; any other verdict falls back cold to the native `qoq-architect` dispatch.

Both sessions close before the next stage starts. At approval, `plan` reports which engine ran each role (including any fallback) and writes an **`Engines`** header line into `index.md` (for example, `explore agy · architect agy`, `explore agy:ipc · architect agy:ipc` on the IPC bridge opt-out, or `architect Claude (agy failed: MALFORMED)`).

## Phase 3 — acceptance criteria are assertions

This is the rule everything else in decomposition follows from. `execute` opens every ticket by transcribing its criteria into failing specs, one to one, before any implementation — so the criteria field is machine-facing.

> "Add rate limiting to the auth routes" is a **title**. "A 6th request inside 60s returns 429" is a **criterion**, because a spec can be written from it before a line of implementation exists.

Anything phrased as work-to-do rather than behaviour-to-observe leaves the red beat with nothing to transcribe, and the agent ends up inventing the assertion it was supposed to be handed. **A ticket that can't be asserted up front isn't decomposed yet** — a sharper test than the size table, and it catches a different failure: five files is an `M`, but "make the config loader more flexible" is unsizeable _because_ nobody can say what it would assert.

Criteria are **derived with the `Scenarios` in view**, so each one is traceable to the journey it serves — that gives it a parent rather than an author, and a criterion serving no scenario is either an invention or evidence the scenario list is incomplete. Where the milestone has a `Contracts` shape, criteria are written **against that shape**, so the developer asserts against the contract rather than against whatever its own implementation ends up returning.

### What shape does an acceptance criterion take?

Every criterion is written so **one spec asserts all of it, once**:

| Rule                             | Shape                                                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| one claim                        | two claims get split, or each names its own spec test — joined, only one gets asserted                                                                         |
| names its evidence               | names the spec file (or output) it's asserted in, and that path sits in `Files`                                                                                |
| a literal, matched exactly       | mapper values and translation keys use exact literals (`toBe`, e.g. `'auth.error.expired'`), never prefix-matching `toContain`                                 |
| `"must not contain"` is scoped   | quotes removed copy literally and names the exact line or section (after grepping current output for that substring) and the spec file receiving the assertion |
| no literal the release rewrites  | e.g. a version stamp asserts equality with the root `package.json` version and names the script that rewrites it                                               |
| a step only a person can do      | names who runs it and what they report back                                                                                                                    |
| not the ticket's own commit hash | that hash exists only after the gates — split any post-commit step into its own ticket, or assert the previous commit                                          |

**It can fail.** Every criterion names the input, fixture, or state in which a wrong implementation fails it — a criterion that stays green with the behaviour missing asks for nothing:

- **A refusal, `"never"`, or skip** gives each clause and outcome its own criterion, on a fixture that holds everything the success path reads so only the guard under test stops it (with an allowed case succeeding on it, and caps tested by exceeding them).
- **Anything proved by absence** uses a probe that also detects the thing when present (live `"once only"` checks use an independent listing; setup-wiring specs do not load the helper themselves first).
- **A selection rule, branch, or parameter** uses a fixture that separates right from wrong (one sample per pattern matching that pattern alone).
- **An accepted input or tolerated error** names what identifies the error that counts as a pass so every other error fails, states the exact comparison rule in `Context`, and rejects near-misses (trailing characters, case changes, shared prefixes).

**It covers every choice.** Any choice written in a Contract or `Context` without a criterion is left to the developer to guess:

- **Branches, formulas, and entry points** — one criterion per branch (ordering, counts, exclusions, add/replace, pass-through vs default, false conditions, failing side effects, documented modes); state formulas walked at empty, below, at threshold, and changed input; checks traced from the real entry point (real `argv` for CLI flags, first run after a setup wizard) to the built or rendered output.
- **Reliability and security gaps become criteria** — parallel requests on a shared-transaction check-then-write, one criterion per failure class on read and write handlers, each fixed security setting on the passed arguments, changed input between a failed resumable run and its retry, removal/truncation markers (including unterminated input), shared host/container logins across a refresh, and abuse cases written into Contract and criteria before dispatch on any `Security sweep: ticket` ticket.
- **Unsafe, racy, or non-obvious observations** say how in `Context` (how each side of an ordering is observed, how re-renders are triggered, stubbing destructive calls on shared paths, connecting extra clients before a race starts and seeing it fail without the guard).

### What gets verified at plan time?

Before approval, `plan` runs or quotes what a ticket depends on so a bad premise never burns three execution attempts:

- **Embedded shell commands**: run once now (in a scratch copy if they write), writing one command per path.
- **Contract rules or scripts** (checkers, lint rules, CI guards): the ticket writing it runs it against its **real input** (fresh clone, full corpus, hydrated page) and lists every known false positive as a criterion before any later ticket depends on it.
- **Ordered CI phases over shared files**: one scenario runs the phases in order against a fixture.
- **Specs that must keep passing**: run them at plan time; where lint rejects the obvious form of a construct, `Context` names the form that passes.
- **Real values, never assumed defaults**: read status codes from route handlers (a create may return `201`), limits/defaults from installed dependency source, factory fixtures from what production writes store (`Context` spells out columns differing from factory defaults), and external service payloads from a real sample quoted in `Context`.
- **Third-party CLIs**: run once with the flags and mounts the product uses, or make verifying that behaviour the ticket's first criterion.
- **Walked-through criteria**: type-check sample inputs, write out each visible string for a real value, and trace the empty-result path.
- **Numeric tolerances and `&&` chains**: a tolerance names its nondeterministic sources, and an `&&` chain states which command still runs after a failure.
- **Claims about tool behaviour, generated output, or copied text**: quote their source (`file:line`, doc URL, or command output) or are marked **vouched for by the user**. Values copied from source say so explicitly so the spec-axis reviewer reads any JSCPD clone as intended. A premise nobody can verify from the repo is marked **unverified**, surfaced at approval for you to vouch for, and tested by the ticket's first criterion.
- **UI tickets under a `Visual sign-off`**: when ported from a mockup, **Context** quotes every ported mockup CSS rule verbatim with its selector, and criteria assert computed styles and element boxes at each judged width (`at 375px .card computes padding: 16px and its box fits the viewport`), not mere element existence. A ticket with no mockup (`<widths>, no mockup`) asserts its layout the same way — computed styles and element boxes at each width, never the stylesheet's text. With or without a mockup, criteria list each element and what holds for it at each judged width (readable text, inside the viewport, nothing covering it including fixed bars) rather than a bare "fits the viewport". Because jsdom lays nothing out, these specs require a real-browser runner (proposed as a new dependency at approval if absent).
- **`Visual check` tags (`obvious` | `review`)**: in any milestone whose **`Visual sign-off`** isn't `no`, every ticket that changes a page gets a **`Visual check`** field judged from the request's wording (not from how easy the ticket looks). Tag it `obvious` when a screenshot settles the outcome by itself (e.g. `"put the plan cards side by side from 768px"`, an element order, or a stated spacing/size), and `review` for a matter of taste (`"make the hero feel more premium"`, an unpinned colour or typeface) or when nothing pins the outcome. In doubt, `review` (and an omitted field defaults to `review`). [`execute`](./execute.md#the-milestone-gate) auto-passes matching `obvious` pages and stops for your eye only on `review` pages — it may promote `obvious` to `review`, never downgrade `review` to `obvious`.

### How to slice

These rules come from mattpocock-skills' `to-tickets`, which can't be invoked from here because its frontmatter sets `disable-model-invocation: true`.

- **Vertical, not horizontal.** A ticket cuts a narrow but complete path through every layer the feature touches (schema, logic, route, UI, the specs for each) and is verifiable on its own. "All the migrations, then all the routes, then all the UI" is three tickets that each pass their gates and deliver nothing until the last one lands — and a defect in how the layers meet shows up only at the end, when every ticket is already committed.
- **Prefactor first.** Make the change easy, then make the easy change. When the feature would be simpler if existing code were reshaped first (a function split, a type widened, a duplicate merged), that reshaping is its own ticket with no behaviour change: its criteria assert the existing behaviour still holds, and every feature ticket that relies on it `Depends on` it.
- **The same change in two places is one helper.** A ticket editing two sibling functions or duplicate blocks alike extracts one shared export. Its **Context** names the helper, its file, and the JSCPD reason (Gate 1 runs JSCPD, so pasting a block twice fails there); blocks that already match get merged by a prefactor ticket. The same holds for one set of annotations repeated across several fields: define it once and share it.
- **The caller is fixed before the refusal.** A ticket that starts refusing an input `Depends on` the ticket that stops callers from passing it.
- **Markup is never filtered by hand.** A requirement to recognise or strip constructs of a markup language (Markdown, HTML, ANSI…) chooses the prompt (when a model writes the text), an existing parser, or a check on the output — never a hand-written filter. That ticket gets **`Attempt cap: 1`**.
- **Mark where the plan can ship (`Releasable`).** Every milestone carries a `**Releasable:**` line (`yes` or `no — <why>`) answering whether the default branch can ship with every milestone up to and including this one merged. Get to `yes` by keeping unfinished work additive or unwired (a new path beside the old one, an export nothing public reaches yet, expand before contract) — a feature flag isn't required. Where that costs more than it's worth, write `no — <why>`. The last milestone is always `yes`. [`execute`'s stacked PRs](./execute.md#how-do-stacked-pull-requests-work-during-execute) cut only after a `yes` milestone:

  ```markdown
  **Goal:** Add the promise-based fetchUser API alongside the existing callback API
  **Depends on:** none
  **Releasable:** yes
  ```

These change how the work is cut, never how a ticket is written: **Files** stay exact paths and criteria stay assertions. `to-tickets` leaves file paths out because they go stale in a tracker; a qoq ticket is executed straight away, and its **Files** is the scope a remediation is checked against.

### How are a ticket's `Files` built from a repo search?

Starting from the architect's **Integration surface**, Phase 3 verifies every ticket's `Files` by searching the repository rather than relying on memory or an earlier milestone's notes:

1. **Paths cited from an advisory or earlier milestone** are verified against the current tree.
2. **A renamed, removed, re-added, or tightened symbol** (function, type, link, heading, label, option list) and **`"no copy remains"` or `"every X"`** search the symbol, its existing entries, and the text built from them (URL, text, type), then edit the declaration in a scratch copy and run the type check. Every hit is listed, specs included (those asserting the whole set or its absence); a removed concept is also searched in its prose forms with a criterion grepping for them.
3. **Behaviour changes** search existing specs for the old output so every affected spec is listed with an update criterion. A new rejection on an endpoint lists every test calling it (fixture-only edits included); a removed output or exit names each absence test and its replacement in `Context`; a deleted spec pairs each behaviour it asserted with a surviving test or adds one.
4. **What the work needs beside the code**: new specs name shared mock stand-ins (putting any missing one in `Files`, never copying a sibling's mock block); tools that must agree include every tool's config; browser journeys include the page under test.
5. **Lists written into the ticket**: allow-lists come from search output plus files earlier tickets create; docs tickets list each claim to remove or move and name where a new section goes.
6. **Each listed spec** is checked against the `max-lines` cap configured in the project's lint config (its active ESLint or Oxlint template); new cases that would exceed it go into a new sibling spec.

Hits that push a ticket past five files split the ticket — they are never dropped to fit.

### Sizing and complexity

**Size stops at `M`.** There is no `L` ticket: more than five files, or crossing a subsystem boundary, means the decomposition isn't finished. Milestones use `S`/`M`/`L`/`XL`, and an `XL` milestone should be its own plan.

**Complexity rates the model and nothing else.** `trivial` | `mechanical` | `moderate` | `judgment-heavy` picks the agent tier the ticket dispatches at. It does not decide which checks run — every ticket runs the identical steps. An inflated rating costs a bigger model and nothing more, which is the right way round for a rating that's easy to get wrong.

**Security sweep** is proposed, not rated: a ticket that touches authentication or authorization, parses input from outside the process, or handles a secret gets `Security sweep: ticket`, and the field is left off everywhere else — off means the milestone sweep only. It needs no switch, because the [sheriff](./sheriff.md) always runs in `execute`; you confirm or strike each proposal at approval.

**Attempt cap** is `1` on a ticket whose retries cannot converge (such as a markup ticket above) and omitted everywhere else (which means the default three-attempt budget). When a capped ticket spends its attempt, [`execute`](./execute.md#escalation) sends it back to you to re-scope rather than escalating tiers.

**No test-only tickets for feature work.** A ticket that ships a feature carries its specs by construction — they're the red beat of its own TDD cycle. Splitting "build it" and "test it" into two tickets describes the same cycle twice and makes the second ticket's subagent write specs against an implementation whose reasoning it never saw. Test-only tickets stay legitimate for what they were always for: coverage over code that already shipped.

### Then the pick gets checked against what actually happened

Size and tier together are one decision — _this much work, delegated to that model_ — and the heuristics above are good defaults for making it. What they can't know is that on _this_ stack, this _kind_ of ticket has been handed to Haiku four times and needed a retry every time. [`execute`](./execute.md#report-the-outcome-back) records how each delegation actually went, so that record exists:

1. **Tag the ticket** — multiple tags, not one: `mechanical`, `architectural`, `pattern-repeat`, or a new one when none of those describe the work. The taxonomy is meant to grow.
2. **Name the stack** it lands in — `react`, `nestjs`, `cli`. A repo with two stacks estimates differently in each, and one averaged bucket hides both.
3. **Ask the script**, which reads `.qoq/estimator.json`:

```bash
node <skill>/scripts/estimate.mjs --tags architectural,mechanical \
  --stack react --size S --tier haiku
```

| Exit | Means                                                                                                           |
| ---- | --------------------------------------------------------------------------------------------------------------- |
| `0`  | the pick stands — in band, or too little data to argue with it                                                  |
| `1`  | **escalate.** Take the dearer `tier` it returns and flag the ticket so approval sees it                         |
| `2`  | **split.** Tickets of this shape keep going undelivered — rephrase or decompose rather than estimating it as-is |

A project that has never run `execute` has no store yet: the script exits `0` with `"verdict": "baseline"` and your own pick stands. That's the normal first run, not a failure.

**A miss is a ticket the tier didn't deliver inside its three-attempt budget.** Most of a bucket missing means the tier was too small, and a bigger model is much the cheaper side of that mistake — so **the adjustment only ever goes up**. There's no downgrade, because saving one rung isn't worth running an experiment on your ticket. Exit `2` is the odd one out: it isn't about the model at all, it fires when tickets of this shape keep ending up **blocked**, which is the same answer as a ticket that can't be asserted up front — it isn't decomposed yet.

What the script returns goes into the ticket's **Estimate** field as one line — tags, stack, verdict, miss count, and the tier change if there was one. Not the raw JSON. That field is what closes the loop: `execute` reports each outcome back against exactly those tags and that tier, so the next plan starts from a record this one improved.

**Read its `lessons` too.** They're what the [retro](./execute.md#the-retro) recorded against this exact bucket: a planning lesson, such as a Context that left the developer guessing or a ticket that should have been two, or a skill lesson, such as a gap in qoq's own briefing that this ticket's Context has to fill. Apply each one to the ticket before you write it; one that doesn't apply goes on the approval's list with a line saying why. The architect's dispatch carries the same planning and skill lessons for each stack the plan touches (`estimate.mjs --lessons --stack <stack>`) — an empty list is the normal first run.

### The self-review is a definition-of-ready gate

Before approval, the plan is read back as the cold subagent that will be handed one ticket of it and nothing else:

- **coverage** — every requirement and every scenario has a ticket behind it
- **no placeholders** — "similar to Ticket 1.3", "handle edge cases", "the auth module" are all unfinished work wearing the shape of finished work
- **exact `Files`, from the search** — paths, not descriptions, each verified by searching the repo rather than recalled. A subagent should never have to grep the repo to find out what "the relevant file" meant.
- **every criterion assertable and shaped** — assertable before the implementation exists, against the milestone's `Contracts` where there is one, and checked against the one-spec shape table above
- **every criterion able to fail** — names the wrong implementation each criterion catches and the fixture or state that catches it
- **every choice asserted** — no choice in a Contract or `Context` is left without a criterion
- **standalone `Context`** — enough that the ticket needs no other ticket, and no part of this conversation, to be done
- **grants paired** — in a plan granting an unattended process anything, every grant wider than the minimum names its criterion
- **mockup quoted** — every ticket porting a mockup quotes the CSS rules it ports and asserts their computed values
- **visual check tagged** — every page-changing ticket under a visual sign-off is tagged `obvious` or `review`
- **verified at plan time** — every embedded command ran, and every claim quotes its source or is marked vouched for or **unverified**

A ticket failing any of these isn't ready to dispatch, and finding that out here costs one edit rather than three attempts and an escalation.

## `--tool` — where the tickets end up

`--tool local` is the default and writes the plan directory and nothing else. `jira`, `linear` and `trello` add one beat after approval: raise the milestones and tickets in that tool. Any other value is a typo rather than a fourth tool — it asks rather than mapping to the nearest one.

**The plan directory is the source of truth in every mode.** `execute` runs off `./.qoq/plans/<plan>/` and nothing else, so the export is a projection for the people who live in a tracker, never a replacement — `--tool jira` still writes the directory, still gets approved the same way, and an export that fails halfway leaves a plan that works.

**The three trackers are experimental; only `local` is tested.** Each is on only when the project's `qoq.config.*` sets its own switch — `future: { unstable_skill_plan_jira: true }`, `…_linear`, `…_trello` — read via `scripts/future-flags.mjs` (`qoq config --json`). It's checked **before Phase 1**: switch off is a one-line stop naming the switch, with nothing grilled and nothing written, because finding out after approval would throw away the whole session. The flag alone never turns it on — an untested write into a team's tracker is a per-project decision, not a per-run one.

| Plan                    | Jira                       | Linear                    | Trello                         |
| ----------------------- | -------------------------- | ------------------------- | ------------------------------ |
| Milestone               | Epic                       | Milestone in that project | List                           |
| Ticket                  | Story under that epic      | Issue in that project     | Card in that list              |
| **Context** + **Files** | description                | description               | card description               |
| **Acceptance criteria** | description checklist      | description checklist     | a checklist named `Acceptance` |
| **Size** XS/S/M         | story points 1/2/3         | estimate 1/2/3            | label `size:S`                 |
| **Agent tier**          | label `qoq:sonnet`         | label `qoq:sonnet`        | label `qoq:sonnet`             |
| **Depends on**          | `is blocked by` issue link | `blocked by` relation     | named in the description       |
| **Status**              | label, not workflow state  | label, not workflow state | label, not list position       |

Two rows there are deliberate refusals. **Status is a label everywhere**, never the tracker's own workflow column: that column belongs to the team, and a state qoq sets on their behalf reads as live to every human looking at it. And **Trello has no relation type**, so `Depends on` goes in the description as plain text — attaching the blocking card looks tidier and carries no ordering, so a reader can't tell which way the dependency points.

Items are raised in dependency order — container, then milestones, then tickets, then the `Depends on` links once both ends exist — and each returned key or URL is written into that item's **External** field before the next one goes out. That's what makes the export idempotent: **a ticket with a non-empty `External` is skipped**, always, so a re-run after a crash doesn't duplicate forty issues into a shared project.

**Nothing here is a sync.** qoq moves a ticket through `todo → done` in minutes, so a tracker qoq wrote once and never revisited is confidently stale within the hour.

## Diagrams — when switched on

`--diagrams`, or `future.unstable_skill_diagrams: true` in `qoq.config`, adds one dispatch after the self-review and before approval: [`qoq-artist`](./mermaid.md#plan-and-replan--before-approval) charts the drafted plan into its `## Diagrams` section, so you approve the shape as well as the text. Off, nothing runs.

## A repo's share of a feature

A plan can be one repo's share of a **cross-repo feature**, coordinated by a chief-of-staff session from [`qoq-fullstack`](../qoq-fullstack.md) that started this one. When the launch prompt names a chief of staff, the requirements are the whole BRD, and the parked technology questions that land here become the first round of `grilling`. **Whether anything lands in this repo is decided first.** If nothing does, no plan is written and the run reports `no changes needed — <one line why>`, which is a valid outcome that unblocks the repos planned after this one. Every grilling round and the approval go to the chief of staff with `SendMessage`, never to a local prompt. On top of the usual plan:

- a **`Feature`** header line, and a **Serves** column in the Milestones table naming the master milestones each row serves;
- a contract consumed from `../contracts/<name>.md` goes **verbatim** into the consuming milestone's `Contracts`, and that milestone `Depends on` the provider, written `<repo>:M<N>`;
- a contract this repo provides is written to `../contracts/<name>.md` once the plan is approved, before the run reports back;
- **Depends on lists only hard dependencies.** Row order is the delivery order, and the chief of staff may ask for the rows to be reordered so another repo is unblocked sooner — the order changes, every number, dependency and file stays;
- a piece another repo needs (a contract, translations, a shared endpoint) goes in its own small milestone, so the consumer waits for that piece alone.

## Approval, then handoff

The plan is saved to `./.qoq/plans/YYYY-MM-DD-<feature>/` — `index.md` with `Plan status: draft` and every milestone row `todo`, plus one `m<N>-<slug>.md` per milestone — then you're asked. The approval summary surfaces everything worth vetoing, confirming, or flipping: **new dependencies** any ticket needs — including any the architect _flagged_, since it never chooses one — the **model ceiling**, if a ticket is rated above the session's own model and no tier exists to escalate to, every ticket whose **tier the estimator moved** (with the bucket's record), every proposed `Security sweep: ticket`, every ticket's **`Visual check`** tag (`obvious` or `review`, for you to flip), every premise marked **unverified** (one you vouch for is re-marked **vouched for by the user**), and every staged `.qoq/plans/<plan>/glossary.md` or `.qoq/plans/<plan>/adr/<slug>.md` file (noting it lands when `execute` starts).

More things get reported here because you **can't see them from the plan**: whether the `grilling` round was skipped (and so `domain-modeling`), whether the architect was (or reported `codebase-design` not loaded), whether a **mockup render** was skipped, and — when an `agy` role was on — which engine ran each role and every fallback. None is a veto item, but they change how hard you should read the acceptance criteria and a `Contracts: none` respectively. With diagrams on, what the artist drew and declined is listed too, one line each.

On approval the status flips to `approved`, the **Commands** header is filled from the project's commands (`.claude/rules/qoq-scripts.md`, so the milestone gate still has the project's full build and test commands in a session days later with no memory of this one), **`Planned with`** records the running qoq version (`node <skill>/scripts/learn.mjs --version`, so retros know which skill rules wrote the plan), and when an `agy` role ran, the **Engines** header line is written. Then the two handoffs, in this order — **export first**, because it's the one that leaves the machine and you should see it land before anything starts changing code, and then [`execute`](./execute.md) is **offered** and run on a yes — except for a repo planning its share of a feature, which offers nothing and reports to the chief of staff, who starts execution. Never dispatched from inside `plan`: folding execution in would put decomposition reasoning back into the context that has to run the plan.
