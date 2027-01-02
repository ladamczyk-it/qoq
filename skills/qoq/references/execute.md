# `qoq execute` — an approved plan in, delivered milestones out

Run a plan to completion by dispatching every ticket to a `qoq-developer` at the
tier the plan already assigned. This command **never implements anything
itself** — its whole job is dispatch, gates, status, and recording delivery.

## Contents

- [Where the plan comes from — `--source`](#where-the-plan-comes-from----source)
- [Loading and resuming](#loading-and-resuming)
- [One ticket at a time](#one-ticket-at-a-time)
- [Spending limits, when the user asks for them](#spending-limits-when-the-user-asks-for-them)
- [The dispatch](#the-dispatch)
- [The ticket is red → green; refactoring is the milestone's](#the-ticket-is-red--green-refactoring-is-the-milestones)
- [Report the outcome back, once per ticket](#report-the-outcome-back-once-per-ticket)
- [Escalation](#escalation)
- [The milestone gate](#the-milestone-gate)
- [Stacked PRs](#stacked-prs)
- [Context on a long run](#context-on-a-long-run)
- [When the last milestone is delivered](#when-the-last-milestone-is-delivered)
- [Setup](#setup)

## Where the plan comes from — `--source`

`--source local` is the default and needs nothing: a plan directory
(`.qoq/plans/<plan>/`, or its `index.md`), or the single approved plan under
`./.qoq/plans/` when the argument is omitted.

**A plan is a directory.** A bare `.qoq/plans/<name>.md` is the single-file layout
from before this version, and nothing here reads it: say so in one line, name
the file, and stop. It isn't converted for the user — a delivered one is
history as it stands, and a live one is re-planned with `qoq plan`.

**The three trackers are experimental**, on the same per-project switch as
`plan --tool` ([plan.md](plan.md)): `future.unstable_skill_plan_<tool>: true` in
`qoq.config`, read through `future-flags.mjs` as SKILL.md says. Check it first. Switch off is a one-line
stop naming it, before anything is asked or read from the tracker; the flag
alone never turns it on.

`--source jira|linear|trello` asks which milestone to run, reads it and its
tickets into a plan directory, and then continues here as if it had always
existed — [references/export.md](export.md) owns that beat, including the two
places it stops. **Read it before anything else on a non-local source**; nothing
below this section knows or cares where the tickets came from, which is the
whole point of importing rather than executing against a tracker.

One thing from there reaches into the loop below: on an imported plan, a ticket
arriving at `done` or `blocked` also writes its status label and commit back to
the tracker. That is the only write, and it's a label, never a workflow column.

## Loading and resuming

**Load the plan fresh from disk every time**, resume or not. The files are the
state — an in-memory copy from earlier in the session goes stale the moment a
ticket writes its commit hash back.

Read `index.md`'s header once per run. Then, before every ticket, run
`node <skill>/scripts/ticket-brief.mjs .qoq/plans/<plan>/`. It prints which milestone
is next (the first row neither `delivered` nor `withdrawn` whose **Depends on**
rows are all `delivered`), its tickets' status, and the next ticket's spec and
the milestone's **Contracts**, as the plan has them. When it lists what `todo`
tickets wait on instead, the milestone gate isn't next: report the waits and
stop. It never prints Logs or
Execution blocks, which grow with every transition and aren't dispatch
material. Read the milestone file itself only to write to it, and **nothing
else of the plan**: never `cat`, glob or search the plan directory, which pulls in
later milestones (the Bash hook refuses the glob). A delivered milestone's file is history, and a later
one's tickets are not this run's business until their turn; what an earlier
milestone established reaches them through their own **Context**, written at
delivery. The one exception is the end-of-plan pass, which reads every
milestone's **Outcome** block.

**A plan with a `Feature` header line** is one repo's share of a
feature ([plan.md](plan.md#planning-a-repos-share-of-a-feature)). The
cross-repo answer comes from
`node <skill>/scripts/feature-status.mjs --root .. --feature <slug>`.
Its `next` entry for this repo is the next milestone, and the script treats a
`<repo>:M<N>` dependency, and a master milestone that hasn't passed
integration yet, the same way as any other dependency that isn't delivered.
When `next.runnable` is false, stop at that milestone boundary and report what
`waitingOn` lists. That's a normal pause, not a blocked ticket. Every question
this run would ask the user goes to the chief of staff named in the launch
prompt, using `SendMessage`. So does a one-line report after every ticket
commit, every milestone gate and every stop. Write to the plan file before you
send it. Nobody reads this session's final text, so never end a turn without
that message.

A ticket sitting at `in-progress` means a previous run died mid-flight.
Reconcile against `git log`: if the ticket's files were committed, mark it
`done`; otherwise re-dispatch it. Don't ask the user to remember what happened.

**A plan directory outside this session's project** (`$CLAUDE_PROJECT_DIR`)
belongs to another repo. Name it, say to run `execute` from a session opened in
that repo, and stop. Every agent's guard confines it to this project, so each
gate there would be refused.

`Plan status: draft` means it was never signed off — send it back to `qoq plan`
rather than executing an unapproved plan.

**Base branch.** The plan header's **Base branch**, else the one the user named
(`--base <branch>` or in words), else **ask**, suggesting the default branch.
Write it in the header. It's the one thing asked about branches and pull requests.
Then, unless already on the plan's branch (a feature plan's `feature/<slug>`),
`git switch -c plan/<name> <base>` and say so.

### Domain docs

After the branch check and before the first dispatch, apply what `plan` staged:
`.qoq/plans/<plan>/glossary.md` and `.qoq/plans/<plan>/adr/*.md`. Skip when neither
exists (an imported plan has none) or the header already has **Domain docs**.

- **Terms** merge into the root `GLOSSARY.md`, one at a time. A new term is
  added, and one defined the same way is skipped. A term the root defines
  differently is a question for the user before ticket 1 (the chief of staff, on a
  feature plan). Every developer reads the root, so a silent overwrite changes
  the meaning of code already written against it.
- **ADRs** move into `docs/adr/`, each taking the next free number at move
  time. They're staged without numbers because another plan can take one first.
  Rewrite links between them to the new names.

Commit the result on its own, `docs: glossary and ADRs for <plan>`, with
`--no-verify` like a ticket commit. Then set the index header's
`Domain docs: applied <hash>`. It asks nothing beyond a clash, because the user
saw the staged files at approval. The header field is how a resume knows it's done.

### Starting check

A finding already in the tree would otherwise be charged to the first ticket. So
after the domain docs, and before a milestone's baseline runs and first dispatch,
run cli.yaml's `check` form with no scope, never `npm run qoq:check`. Do it only
while every ticket of that milestone is `todo` or `withdrawn`. Once one has
started, skip it and say so: Knip would report exports a later ticket uses.

- **Exit 0** → carry on.
- **Exit 3** → show the findings and **ask**, unless the header's **Starting
  findings** already lists them all:
  - **Fix first** (recommended): `qoq fix`, then commit the result on its own,
    `chore: clear findings before M<N>`, with `--no-verify` like a ticket commit.
    An export a ticket's **Context** or **Contracts** names stays.
  - **Carry on**: list them in the header's **Starting findings**. No gate is
    loosened: one in a file a ticket touches is still fixed there. Any other goes
    on **Gate evidence**, never into a ticket.
    File them ([issues.md](issues.md)).
- **Anything else** is no verdict: report it and stop.

## One ticket at a time

Tickets go out singly, in dependency order then plan order — the first whose
dependencies are all `done`.

No parallel mode exists, and no flag for one: two subagents committing into one
index is a failure no gate catches.

## Spending limits, when the user asks for them

`--session-limit <pct>` and `--weekly-limit <pct>`, each also as `-cc` (Claude)
or `-agy`. **Any of them given → read [limits.md](limits.md) now**, and run its
check before dispatching each ticket. **None given, no gate**: no check, nothing
fetched, and that file isn't read.

## Suggested cases first

A ticket whose **Files** name a spec gets one `qoq-test-advisor` read before its
developer: the brief `ticket-brief.mjs` printed from `next:` on, and the path to
`references/test-conventions.md`. A ticket with no spec skips it.

Save what it returns under **Suggested cases** in the ticket's Execution part,
one line per case, each indented under `**Suggested cases:**`, or `none`. Its `notes` go on the ticket's **Advisories** line
and to the developer with the cases: a contradiction it confirms is a `plan`
hand-back before any code is written. A list already there is reused, on a resume and on
an escalation, unless the ticket's text changed since: then ask for a new one.

It's advice, so it never blocks and costs no attempt. A return that doesn't
arrive or doesn't parse is a Log line and `- **Suggested cases:** none` on the
ticket, so the developer still goes out.

## The dispatch

Every dispatch carries, verbatim:

- the ticket's **id**, **Context**, **Files**, **Acceptance criteria** and
  **Suggested cases**, and the **milestone's `Contracts`**: the whole output of
  `node <skill>/scripts/ticket-brief.mjs .qoq/plans/<plan>/ --dispatch`, pasted
  as is. Never "see the plan", which resolves to nothing on the other side. A
  `Contracts` of `none` is a normal value and is passed as such. Exit 2 means no
  dispatch: a missing list is [Suggested cases first](#suggested-cases-first)'s
  to get.
- the advisor's `notes`, when it has any
- the **paths to `references/test-conventions.md` and
  `references/code-conventions.md`** in this skill — a subagent has no way to
  work out where the skill lives
- the **model** for the ticket's tier, passed explicitly
- the attempt budget (three, or the ticket's **Attempt cap**), with explicit
  permission to hand the ticket back rather than narrow it
- after a failed gate, **resume** the developer (SKILL.md) with the **digest or
  the verdict verbatim** plus which attempt this is. A fresh re-dispatch carries
  the full brief, and pastes the last return in whole too

**No limit of your own** on code inside the ticket's **Files**, in a dispatch or
a resume. A limit the work needs belongs in the ticket's **Context**, checked
against what the lint gate requires.

**Not the milestone's `Scenarios`.** Those are journey-level and a ticket is not
— they'd be context the developer can't act on, and the one thing worse than
missing context is context that invites work outside the `Files` list.

Write the ticket's **`Log`** at each transition — dispatch, each gate verdict,
each re-dispatch (`resumed` or `fresh`), `done` or `blocked` with the hash. It's orchestrator-written
because only this thread sees the transitions: `Status` says where a ticket
ended, and the `Log` is the only thing that says how it got there.

**Every failure line names its gate, its category and its evidence**:
`qoq fix FAIL — convention — no-restricted-imports src/api.ts:12`. The milestone
retro reads nothing but these lines, and "FAIL" alone gives it nothing to learn
from. [retro.md](retro.md) owns the category list and what to do with a handoff
that arrives without one.

## The ticket is red → green; refactoring is the milestone's

**The ticket runs `tdd`'s loop**: one acceptance criterion at a time, a failing
assertion proved red, then the minimum that turns it green, then the next. The
milestone's `Contracts` and the ticket's criteria are the pre-agreed seams `tdd`
requires — the user approved them with the plan, so nothing is asked again here.

**Refactoring is not in the ticket.** `tdd` puts it in review, and here review is
the milestone: `qoq refactor --decisions auto` over every file the milestone's
tickets touched.

There is no per-ticket standards pass: a `trivial` ticket and a `judgment-heavy`
one run identical steps at different tiers.

### Two gates per ticket, in this order

```
developer hands back → qoq fix --skip-knip (scoped) → qoq-test-reviewer → commit
```

Dispatch a reviewer, at any gate, only once what it reads is confirmed written:
the return, the report file, the commit.

Read the block the developer's return ends on (`agents/qoq-developer.md`).
`status: handoff` runs neither gate. With `blocker_kind: model` it goes straight
to **Escalation**. A return with no block, or a resume whose return never
arrives, gets one `SendMessage` asking for the block, no attempt spent, and a
Log line `hand-back re-requested`: a gate on the tree alone has nothing of the
agent's own evidence. A `green` block with no `check:`, whose `proof` leaves out
a criterion clause, or whose `cases` leaves out a suggested case, is handled the same
way. Write each answer beside its case on the ticket. A skip with a reason stands: it's recorded,
never sent back. Still none, or a `maxTurns` stop, goes to **Escalation**.
With `blocker_kind: plan` it doesn't escalate, because the blocker is in the
ticket and no tier is allowed to change the ticket. Bring the user the `blocker`
verbatim and ask what the plan should say. Leave the ticket `in-progress` and
write a Log line. Edit the plan only with the user's answer. Then re-dispatch at
the ticket's own tier with a fresh three-attempt budget: it is a different
ticket now. File its estimate as `scope-expansion`, since the ticket that got
built isn't the one that was estimated.

A Gate 2 `APPROVED` carrying a `contract:` advisory takes that `plan` path
before the commit, with the advisory as the `blocker`: specs faithful to a wrong
Contract cost the milestone review more to unwind. If the user keeps the
Contract, commit as usual.

**Gate 1 — `qoq fix --skip-knip`, scoped** to the developer's `files`, spec and
source both. Scoped, because the verdict has to be about this ticket and nothing
else, and because the `ticket` form runs `qoq staged` over just those files. A
ticket doesn't pay for a repo-wide run.

**Knip is off here.** It reads the whole repo, and mid-milestone that repo is
missing every ticket after this one. An export ticket 4 will consume is
unreachable while ticket 3 is the newest code, so the finding is false, and
acting on it deletes what the plan told the developer to build.

That's true of the developer's own scoped run too, which is why it uses
`ticket_scoped`. Everything else — format, ESLint, JSCPD, the rest — is a
property of the file in front of it and stays on.

**A ticket that adds a spec under shared-state test config also runs the
project's `test`, once, after Gate 1 passes.** Shared state is in the config of
the project's `runner`: a `globalSetup`, `isolate: false`, a single worker, or a
setup file that opens a database, a server or a fixture other spec files also
use. A scoped run only sees the new spec, so its leak into another file
otherwise surfaces at the milestone gate as one more ticket. Red counts as a
Gate 1 FAIL, the other file's failure as the digest.

**Gate 2 — `qoq-test-reviewer`**, read-only, over the developer's `specs`. Its
dispatch carries those files, the ticket's acceptance criteria, the milestone's
`Contracts`, the path to `references/test-conventions.md`, and any `not run:`
lines from `proof`. The other `proof` lines stay here, and so do the suggested
cases and their answers: the reviewer reads fresh. A re-review also carries the
last verdict verbatim, which is all it checks. After a changed ticket or
Contract, the next review is a first review again.

Any other advisory on an `APPROVED` than a `contract:` one goes on the ticket's
**Advisories** line. It never sends the developer back.

**A ticket with `Security sweep: ticket`** gets one more read after Gate 2: an
early `qoq-sheriff` sweep over its own diff, before
the commit. What it finds and what that costs the ticket is
[sheriff.md](sheriff.md)'s.

**`qoq fix` runs first because it rewrites formatting**, and there's no point
spending a semantic read on text that's about to change.

**Gate 2 sits before the commit**: no ticket is finished without proof its tests
are real. Never do its read on this thread instead. You hold the developer's own
report, which primes you to accept.

**Both gates run here, not inside the developer.** The developer proves its own
work — the project's `test:one` and `build`, then the CLI's `scoped` form over
the files it touched — and hands back that list. A `FAIL` or a `REJECTED`
re-dispatches it, and the commit happens here after both gates pass, so nothing
reaches history unproven.

**A ticket whose Context names `Closes #<n>`** carries that line in its commit
body.

**The commit body quotes every `comments_removed` entry** — location, the
comment verbatim, the reason. A comment that predates the ticket may be the only
record of a decision ([code-conventions.md](code-conventions.md)); once it leaves
the code, the commit is the only place left that holds it.

### The commit passes `--no-verify` — and so does any push

`git commit --no-verify` on every ticket, because the two gates above **are** the
verification, run over exactly this ticket's files a moment earlier. A
`pre-commit` hook would re-run them, and one that runs the project's full check
brings Knip back and blocks the commit on the false finding above.

The unscoped check isn't skipped. It runs at the milestone gate, Knip included,
with the full build and suite. So a push the user asks for once that gate is
green carries `--no-verify` too.

A `REJECTED` verdict is re-dispatched **verbatim, never summarised.** The
developer is forbidden from editing a green assertion on its own judgment, and
this verdict is its single exception — scoped to exactly the assertions the
verdict cites. Summarise it and you've either widened that licence or destroyed
it.

The developer's own scoped run doesn't make Gate 1 redundant: it writes no
reports, so the digest and the retry budget that acts on it both live here. What
it does is stop a whole dispatch-and-gate round being spent on a formatting
finding.

**The attempt budget is three, shared across both gates.** An attempt is an
attempt whichever gate consumed it. Three rounds and still not right means the
ticket is mis-rated, which is what escalation is for.

### On `done`: tick the criteria with their evidence

Gate 2's `APPROVED` comes back with the **criterion → assertion mapping** it had
to build to reach that verdict. Tick each acceptance criterion in the plan and
write its `spec/file.ts::test name` beside it, **from that mapping** — never from
your own reading of the diff, which is the reading the gate exists to replace.

Without it a delivered plan reads identically to an undelivered one. The
developer's `advisories` go on the ticket's **Advisories** line.

### The test cycle stays the developer's own

Never dispatch `qoq test` or a `qoq-tester` for a ticket's specs: the developer
writes each criterion's assertion itself, and `qoq-developer.md` says why. Gate 2
is the independent check on what it wrote.

## Report the outcome back, once per ticket

The moment a ticket reaches `done` or `blocked`, tell the estimator how its call
turned out — this is the only place in the system that knows, and a plan
approved next week is estimated from it:

```bash
node <skill>/scripts/estimate.mjs --record --tags <the ticket's tags> \
  --stack <the ticket's stack> --tier <the tier the plan assigned> \
  --outcome success|failure --attempts <n> \
  --attribution as-estimated|scope-expansion --summary "<the ticket title>"
```

On an imported plan the ticket's **External** field gets the same news — status
label, commit hash as a comment — in the same beat, so the two never drift.

Tags and stack come from the ticket's **Estimate** field verbatim, the tier from
its **Agent tier**. The estimate being graded is _this much work at that tier_,
and an outcome filed under a different tier grades a decision nobody made. On an
escalated ticket that still means the tier the **plan** assigned: the rung that
was picked is the thing that turned out to be wrong.

`--attempts` is the count actually spent, including a re-dispatch after a failed
gate and including the attempts that ran at the escalated tier.

**`--outcome` is about delivery, not about how hard it was**, and the two verdicts
it feeds are different questions:

- `success` — the ticket is `done`. Still `success` if it took three rounds and an
  escalation to get there; the attempt count already says the tier was
  mis-picked, and that's a tier problem with a tier-shaped fix.
- `failure` — the ticket ended `blocked`. Nothing delivered it, at any tier the
  ladder could reach. That's the ticket being wrong rather than the model, and
  it's the only thing that makes the estimator recommend a split.

Filing a hard-won `done` as a failure is the mistake to avoid: it tells the next
plan to decompose a ticket that was fine, instead of telling it to spend a bigger
model.

**The attribution is yours to judge, and it's the whole reason this signal is
worth anything.** Two very different things make a ticket take three attempts:

- `as-estimated` — the ticket was what the plan said it was, so the estimate is
  graded on it. This is the value for a clean first-try `done` too: it counts as
  a miss only on `failure` or after more attempts than the budget.
- `scope-expansion` — the developer found work nobody knew was there: a
  migration nothing mentioned, a broken assumption upstream. The ticket that got
  built isn't the ticket that got estimated, so grading the estimate on it
  teaches the next plan a lie. It's counted separately and never touches the
  mean.

When it's genuinely both, call it `scope-expansion`. A false miss quietly
degrades every future estimate for that combination; a missed one costs a single
data point.

## Escalation

A dispatch that fails because the tier's model doesn't resolve isn't an
attempt. Don't count it, don't record it with `estimate.mjs`, and don't escalate:
nothing about the ticket was tested. Stop at that ticket and follow SKILL.md's
rule for a tier that doesn't resolve. Once the user has mapped it, re-dispatch at
the same tier. If they decline, stop.

Three attempts spent across both gates, or a `model` handoff at any attempt,
exhausts the ticket at that tier. A `plan` handoff never gets here, and neither
does a ticket with an **Attempt cap** that spends it: take the `plan` path and
ask the user whether to re-scope. Dispatch a
fresh agent one tier up with the last return pasted in whole — its `blocker` verbatim on a
handoff — plus the last digest or verdict;
it's the most useful context the next attempt can have. Record the escalation on
the ticket even when the escalated run then passes: it's how a resume knows not
to retry the tier that already failed, and how the user sees which tickets were
mis-rated.

**A red suite is `flaky` only once the same code has also passed**
([retro.md](retro.md)'s definition); a hand-back or a Log line that says so
without that pass is re-categorised. Red twice on the same code is a
regression, not a retry: before the next dispatch, bisect with the suite that
went red
from the commit this milestone started from, green at the previous milestone's
gate, to HEAD, and put the first bad commit in the digest.

Bisect in a scratch clone, `git clone <project> <os tmpdir>/qoq-bisect/<plan>`, so
uncommitted ticket files stay put. It has no `node_modules`: install from the
lockfile first, and again at any commit that changes it, then run `build` if the
suite needs it. **Prove the start commit green there before testing any other.**
Red there means the clone can't run this suite (an untracked env file, a
service), so every commit would look bad: there's no first bad commit to name.
Say so in the Log, and put both red runs in the digest instead.

At the top rung there's nowhere to escalate to. Mark the ticket `blocked` and
bring the user the report. Two things it could mean, and the report usually says
which: the ticket is bad, or the session's own model is too small for it.

## The milestone gate

When every ticket in a milestone is `done` or `blocked`:

1. `qoq refactor --decisions auto <union of every ticket's files>`, the union
   being `ticket-brief.mjs --union`'s output — the whole
   [refactor.md](refactor.md) procedure, not a reading of the files: its green
   base and assessments 1–3 in `qoq-refactorer`, then `qoq-designer` for the
   fourth, applied by the refactorer resumed. Each design finding goes on the
   Outcome block's **Design** line with the designer's own opening line, so the
   user reads the problem and not a count. A lead that reads the union itself and calls it clean has skipped
   the gate. `--decisions auto` because nobody is watching — the safe tier is applied and
   everything shape-changing comes back as an advisory. The specs are in that
   union, so cross-ticket spec problems — duplicated setup across four tickets,
   one boundary mocked three ways — are already assessments 2–4's job. JSCPD
   skips spec files by default, so assessment 1 never sees them. No third gate is
   needed here.
2. The project's **full** build and test suite from the project's commands — not the scoped
   variants a ticket gate uses. With the stderr digest on
   ([test-conventions.md](test-conventions.md#stderr-digest)), its report
   is compared against `baseline-m<N>.json` with `stderr-new.mjs --accepted`.
   Before the milestone's first ticket is dispatched, one full-suite run writes
   that file in the plan directory, and a resumed milestone reuses it. Its
   `ACCEPTED` lines are accepted without asking and listed on **Gate evidence**.
   A `NEW` line is red.

   When the milestone's **Scenarios** include browser journeys and the project
   has a script for its browser suite, run that too. Before the first ticket is
   dispatched, run it on the starting commit and write the failing test names to
   `browser-baseline-m<N>.txt` in the plan directory; a resumed milestone reuses
   it. At the gate, a failure on that list isn't the milestone's and goes on
   **Gate evidence**; any other is red. A run that executes no test is no pass:
   say so there. No script → nothing changes.

**This is where Knip runs, in full.** The green base is a plain `qoq fix` over the
union, with no `--skip-knip`: every ticket that was going to consume an export now
exists, so what it reports here is real dead code.

Red → write the failure up as a new ticket: sized, rated, dispatched like any
other. Don't patch it on this thread; the lead doesn't implement.

Green → **sheriff**, always. `qoq-sheriff` sweeps the
milestone's combined diff for logic-level security problems, and its findings
are routed, remediated or recorded before anything below runs —
[sheriff.md](sheriff.md) owns all of it, including the two places it stops the
run. On `agy` when the map says so ([agy.md](agy.md)), with the milestone's
sessions closed once its gate passes or it ends `blocked`.

Then **review**, always. `qoq-reviewer` reads the milestone's
final diff, security fixes included, on two parallel axes. Spec checks it
against its Goal, Contracts and criteria for wrong turns, scope creep and
cross-ticket inconsistency. Standards checks it against the project's
conventions and `code-review`'s smell baseline. Its findings are
routed, remediated or recorded before anything below runs.
[review.md](review.md) owns all of it, including the two places where it stops
the run. On `agy` when the map says so, the same way.

Then **visual sign-off**, when the milestone's **Visual sign-off** isn't `no`.
Screenshot every page the milestone changed at each listed width. Hold each
`obvious` ticket's pages against its request and the mockup yourself. A match,
with nothing overflowing (`scrollWidth > innerWidth`), clipped or overlapping,
auto-passes and isn't shown. A mismatch, a break or a screenshot you can't call
moves the ticket to `review`, logged on the ticket. Never move one the other
way: the user approved the plan on those tags. Set each `review` ticket's pages
beside the mockup at the same width, or beside the ticket's request when there
is none, and stop for the user's yes. No `review` page → no stop. No browser
tool → ask the user for screenshots of every changed page, then judge the same
way. Each difference they reject is a new ticket, like a red suite. The
auto-passed pages and the verdict go on **Gate evidence**.

Then **document**, when docs are on (Setup), then **deliver**. `qoq-scribe`
runs in plan mode over the milestone — [document.md](document.md) owns how,
followed by `qoq-artist` when diagrams are on too ([mermaid.md](mermaid.md)) — and
its `docs(m<N>)` commit lands before the Outcome block is written, because the
milestone file as the gate left it is its input. Docs off → straight to
delivery, no Docs advisories line. It never stops the run: a question or a
finding becomes a **Docs advisory** in the Outcome block, walked through with
the user at the end of the run.

Then **retro**, when any ticket in the milestone took more than one attempt,
escalated or ended `blocked`. `qoq-retro` reads the milestone file's Logs and
returns lessons, which go into the milestone file as its `## Retro` section
before the Outcome block is written. It never stops the run and changes nothing
yet. [retro.md](retro.md) owns all of it. No retries → straight on, no Retro
line.

Then **deliver**. Nothing moves: the milestone file stays where it is.

1. Write its **Outcome** block at the top of the milestone file, above
   **Scope** ([../assets/plan-template.md](../assets/plan-template.md)). Gate
   advisories go into it; one that never reaches the Outcome block is as lost
   as one never looked for.
2. Set the milestone's index row to `delivered <YYYY-MM-DD>`, with the
   **Delivered** sentence as its Summary.
3. Update later milestone files' ticket **Context** with anything this
   milestone established, while it's still in front of you. A later milestone's
   run reads only its own file, so a decision this one made reaches it here or
   not at all.
4. Commit the plan files on their own, `docs(plan): deliver M<N>`, with
   `--no-verify` like a ticket commit, and `--allow-empty` because a project may
   git-ignore `.qoq/plans/` and the commit still has to exist. The delivery is then in
   git, and it's the second boundary where the compact offer below can come.
5. [`publish`](#stacked-prs) the delivery.

The milestone row goes `in-progress` when its first ticket dispatches, and the
plan's status goes `complete` with the last row delivered.

**Record what the gates proved, not that they ran.** The Outcome block's **Gate
evidence** field takes the refactor's verdict and the suite's result as reported,
plus the sheriff's and the reviewer's verdicts, each naming its engine when an
`agy` role was on ([agy.md](agy.md)), and the retro's
lesson count on the **Retro** line when it ran.
"Green" is a claim; "refactor clean, 412 passed / 0 failed" is evidence, and an
Outcome block is read by people who can no longer see the run.

## Stacked PRs

On by default: the user wants pull requests to review while the plan runs, so
never ask before pushing or opening one. `qoq-pr-manager` does the work. Dispatch
it with the plan directory and a mode:

- **`preflight`**, before the first ticket. `off` (`prLines: false`) → no more
  dispatches. `ready` or `branches-only: <why>` → say which and carry on.
  `setup: <what>` → ask the user once to install or authorize it (`! gh auth
  login` is theirs to type; on a feature plan the question goes to the chief of
  staff), then dispatch `preflight` again. A no → say `branches only` in every
  later dispatch.
- **`publish`**, after each delivery commit, and with `final` after the sign-off.
  Put each PR URL it returns on the `**PR:**` line of its milestones' Outcome
  blocks, committed with the next delivery. Never wait for a merge.
- **`propagate`**, after a fix to an open slice. `git switch` to that slice's
  branch, fix and gate it like a ticket, commit, `git switch` back, dispatch. A
  fix to a merged slice goes on the plan's branch.

Merges are the user's: bottom first, with a merge commit.

## Context on a long run

The plan files are the run's whole state, so no progress is lost to a compaction.
The rules are: this file goes, and only the start of `SKILL.md` is kept. When the
plugin's hooks are on, a compacted session is told to read both again and to run
`ticket-brief.mjs`. After a compaction with no such note, do the same yourself.

After a ticket commit or a delivery commit, the plugin's hook may add a note that
context is at N% of the auto-compact window. Ask the user once then: compact now
(they type `/compact`, then `/qoq execute <plan>` resumes from the files) or
carry on. On carry on, don't ask again until the next milestone is delivered;
auto-compact covers the rest. On a feature plan the question goes to the chief of
staff. Never offer it anywhere else: mid-ticket or mid-gate, a compaction drops
the return or digest the next step acts on.

## When the last milestone is delivered

In this order:

0. **The final retro**, when any milestone had one. It merges the milestone
   retros into the index's `## Retro` section, even when there was only one
   to merge, and records the planning and skill lessons without asking. Code
   lessons are the one question: on a yes, one follow-up milestone is appended
   to this plan and run before anything below.
   [retro.md](retro.md) owns it, including why there's never a second follow-up.
1. **The end-of-plan review, then its gap decisions.**
   [review.md](review.md) covers both, and also when the pass is skipped.
2. **The advisory walkthrough**, once: every milestone's Refactor, Design, Docs,
   Security and Review advisories, each with its own options. Refactor
   and Design advisories are the milestone gate's judgement-tier findings — with no
   refactor beat in the ticket, they are the only place a shape problem in
   delivered code reaches the user, so they're walked through even on a run
   with every experimental flag off. Each Design entry ends `fixed`, `deferred`,
   `declined` or `open advisory`. `declined` is only for a no the user said, with
   their reason when they gave one: it keeps the finding from later designer runs,
   so one they left undecided is an `open advisory`.
   What it leaves open is filed
   ([issues.md](issues.md)).
3. **The sign-off.** The summary from [review.md](review.md), and the user's
   yes written into the plan header.
4. [`publish` with `final`](#stacked-prs).

## Setup

**`tdd` first — the base every spec in this run is written against.** Is it in
your own available-skills list, under any name? Not there → **stop**, even if
its files are on disk: a disabled plugin stays in the cache, and the list is the
only thing that knows it's off. The developer and test-reviewer list `tdd` in
their `skills:` frontmatter, so Claude Code preloads it into them — but an agent
whose `skills:` entry doesn't resolve starts without it and says nothing, which
is why this check can't be skipped.

**Don't invoke `tdd` here**: its instructions are for whoever writes the test,
and loaded into this thread they pull it into writing the specs itself instead
of dispatching. The stop has no proceed-without:

> `tdd` isn't installed, and every spec this run writes is built on it. It
> normally arrives with qoq as a plugin dependency; install it with
> `/plugin install mattpocock-skills`, then `/qoq execute` again.

**Docs are experimental and off by default.** They're on only when the run was
invoked with `--docs`, or when the project's `qoq.config.*` sets
`future: { unstable_skill_docs: true }`, read through `future-flags.mjs` as
SKILL.md says. Decide it once here and say which in the run's opening line.
**The sheriff** isn't a switch. It runs at every milestone gate and on every
`Security sweep: ticket` ([sheriff.md](sheriff.md)). **The review** isn't a switch
either. It runs at the milestone gate after the sheriff, and again once at the
end of the plan ([review.md](review.md)).
**On `agy`** — _experimental_, and config only: `execute` takes no `--agy`. Its
test advisor, sweeps and reviews follow the engines map `entry.mjs` printed from
`future.unstable_skill_agy_test_advisor`, `…_sheriff` and `…_review`. Say which roles are on in the
run's opening line, and hold the map for the whole run ([agy.md](agy.md)).
**Diagrams** are the same kind of switch — `--diagrams`, or
`future.unstable_skill_diagrams: true` — and need docs on to do anything
([mermaid.md](mermaid.md)).

Commands come from the project (SKILL.md). The plan's **Commands** header is a convenience
copy for a session that has one and not the other.
