# QoQ — why it's built this way

**Maintainer reference, not the spec.** Nothing here is loaded by an agent at
run time, and nothing here is a rule. `skills/qoq/SKILL.md` and the command
references are the spec; this file holds the reasoning behind their design —
the arguments a person needs when deciding whether to change something, and
which an agent executing a command would pay for on every run without ever
acting on.

The split is the same one `docs/qoq-workflows.md` already makes for diagrams: a
picture an agent can't act on doesn't belong in its context, and neither does an
argument about a decision that has already been made.

**When a rule changes, the rule moves in the skill and its argument moves
here.** A design note describing a rule that no longer exists is worse than no
note — it reads as current and nothing contradicts it.

| Topic                                 | Spec                             |
| ------------------------------------- | -------------------------------- |
| [Handoffs](#handoffs)                 | `references/cli.yaml`            |
| [Entry](#entry)                       | `SKILL.md`                       |
| [Project commands](#project-commands) | `SKILL.md`                       |
| [`fix`](#fix)                         | `references/fix.md`              |
| [`refactor`](#refactor)               | `references/refactor.md`         |
| [`bump`](#bump)                       | `references/bump.md`             |
| [`plan`](#plan)                       | `references/plan.md`             |
| [`replan`](#replan)                   | `references/replan.md`           |
| [`execute`](#execute)                 | `references/execute.md`          |
| [`test`](#test)                       | `references/test.md`             |
| [`document`](#document)               | `references/document.md`         |
| [`mermaid`](#mermaid)                 | `references/mermaid.md`          |
| [Code conventions](#code-conventions) | `references/code-conventions.md` |

## Skills this one builds on

The full list, with links to each source repository and whether qoq uses the
skill or adopted one of its ideas, is in the README's
[Built on](../README.md#-built-on) table. The notes below explain why each
command uses what it uses.

## Entry

**Why a plain request picks its own command (2026-12-25).** The description
triggers on requests that never say `qoq`, and those carry no command word, so
"clean up the lint" stopped to ask which command. An obvious mapping is now taken
and named in one line. Two candidates are still a question.

**Why the invocation and call tables are in `references/usage.md`.** Claude Code
re-attaches only the first 5,000 tokens of a skill after compaction, and
`SKILL.md` had outgrown that. Both are lookups each command's reference already
covers for itself.

## Project commands

**Why there is no discovery step (2026-12-25).** qoq used to derive the test,
build and runner answers into `.qoq/discovery.json`, gated by a hash of
`package.json` and the lockfile, and passed the record's path to every agent. A
committed `.claude/rules/qoq-scripts.md` holds the same answers, loads into every
session and agent on its own, and serves work done outside qoq too. The script,
the hash and the record had nothing left to do. The accepted cost: nothing
checks that the file still matches `package.json`, so a renamed script shows up
when its command fails.

**Why script names aren't forced.** Only `qoq:check` and `qoq:fix` are
required. The other commands are written down as the project has them, so no
project renames a script for qoq.

**Why the generic gate text is a rule, not skill text (2026-12-25).** A change
made outside a `qoq` run needs the same gate, and the skill's standing rules only
load inside one. `.claude/rules/qoq.md` loads in every session, so the gate,
the green base and "never buy green" live there, and `SKILL.md` carries no copy.
The accepted cost: a project with the skill and without the rule has no
"never buy green" line in the orchestrating thread.

**Why the gate runs the project's `qoq:check`, and only that name (2026-11-22).**
For a while the gate was a constant, `npx qoq --check --json`. That ignored the
project's own script: a `"qoq:check": "qoq --check --skip-outdated"` still ran outdated.
Now `check.mjs` runs `npm run qoq:check -- --json` and the `fix` form runs
`npm run qoq:fix`, both verbatim, so the project's flags hold. No skip parser:
the script is the source of truth, and quoting it on the digest's first line
says what ran. Only those two names are read. Guessing from `lint` or
`foo:check` is how a script with unrelated flags would quietly change the gate,
and a fixed name can be documented in one sentence. Both are required:
the run asks to add a missing one, and
the only answer it takes is adding that script. A fallback to the old
constant would be a second code path to keep in sync, and `--json` is appended
by npm, so each script must be a single `qoq` command (README).

The cost of the old arrangement wasn't only tokens. Two fields concatenated as
`<run> <check>` meant every caller had to be told the concatenation, and a record
that failed to carry `check` was a set of flags for an agent to invent.

**Why the CLI's real shape is written down where it can't be guessed.** Two of
its properties fail silently: positional arguments are tool _names_, so
`npx qoq --check src/auth` quietly asks for a tool that doesn't exist; and
`staged`, the only path-scoped command, writes no reports unless it's given
`--json`, which only the gate's ticket form passes. An agent reasoning from "the
scope is positional everywhere" would get both wrong and report a clean project. Neither is derivable from the skill's own
conventions, so both are stated rather than left to inference.

**Why that statement is a YAML file and not prose.** `references/cli.yaml` is the
only file here that isn't written for a reader — it's a lookup table: keys for the
four invocations, the report path, the two helper scripts with their exit codes,
a `facts` list of the five things that fail quietly, and `may_run`, which says
per command and per agent what that thread is allowed to invoke. Prose was the
wrong shape for it twice over. It was duplicated into four files the moment more
than one thread needed it, and a flag stated in four places is a flag that drifts
in three; and the whys around it were re-read on every dispatch by agents that
needed a command line, not an argument. YAML costs about a third of the tokens
the same content cost as a Markdown section, and it can be diffed for drift by
eye. What stays in prose is only what stops a wrong action in context — the
writers' "the gate is your caller's" — and each of those now sits in exactly one
agent file. The checker's "never reuse reports the script called stale" became
code in `check.mjs`.

**Why `SKILL.md` doesn't restate any of it.** It named the file and then
described its contents, and the command references pointed back up at that
description — so a fact about the binary had three homes and the dependency ran
in both directions. The router now does one thing in both places: it says which
file answers which question. Nothing under `references/` or `agents/` refers to
`SKILL.md` at all any more, which is what makes each of those files readable on
its own — an agent gets one of them pasted into a cold context and can act on it
without a file it will never be given.

**Why the writing agents got the CLI, and only `staged`.** `qoq-developer` and
`qoq-tester` were forbidden the binary outright, on the grounds that a second
answer to "is this clean" would compete with the gate. But the cheapest lint
finding still cost a full dispatch-and-gate round trip. `npx qoq staged` over the
files an agent just wrote is scoped, takes seconds, and produces no digest — so
it cannot compete with the gate, because the gate _is_ the digest. `--fix` and
`--check` stay out for a reason that outlives the policy: neither takes a path,
so either one would leave the caller unable to tell the ticket's diff from the
reformat.

**Why there is no checker agent any more (2026-11-22).** `qoq-checker` was a
Haiku agent whose whole job was copying commands: `reports-current` → the check →
`summarize`, then return the digest. The 2026-10-21 audit had already found that
`summarize.mjs` did all the grouping. What was left needed no model, and a script
does it identically every time. `check.mjs` is one Bash call on the `fix`
thread. Only the digest enters that context, which is all the agent's return
ever put there. It enforces in code what the agent's body asked for in prose:
reports are reused only when the marker shows the same mode and script wrote
them, so a ticket run's missing Knip report can't back a full verdict, and a
ticket run's only for the files they were written over, or one ticket's gate
passes on another's reports; the report
files are emptied before a run, so a tool the project's script skips can't
reappear from an old report; the CLI is built first when it's a workspace
symlink. The guard hook, which existed to stop a reporter from editing, has
nothing to guard, because the script never edits.

The crash header is new. The CLI reports a thrown tool as a bare `Unknown error!`
and writes no report for it, so a crashed tool used to read as a clean one.
Without the agent there's nobody to say "the CLI errored", so `check.mjs` says
it: a partial digest under a `⚠` header and exit 2, which `fix` reports as no
verdict. A stderr tail wouldn't help, since all it would say is `Unknown error!`.

A ticket that only deletes files, or only touches docs, has nothing for any tool
to report, and "no reports" would read as no verdict forever. So the ticket form
alone takes it as exit 0 and says so. `staged` itself drops deleted paths and
skips lint when nothing is lintable, because the developer calls it directly; a
full run that finds nothing to lint still crashes, since that means a broken
config.

An unparsable report is exit 2 for the same reason, even beside real findings: a
tool whose report can't be read has no verdict, so neither does the run. It also
drops the reuse marker, or the same broken file would be read on every rerun.

Findings exit 3, not 1. A node that can't start the script, given a relative path
from the wrong directory or a plugin install with no `.claude/skills/qoq` copy,
exits 1. Evals showed the fix thread writing that relative path, so with findings
on 1 a script that never ran would have read as "findings" and started a fix
loop over nothing. With findings on 3, any exit but 0 or 3 is no verdict.

**Why `entry.mjs` exists. Three scripts already owned the three head-of-run
answers, and `SKILL.md` carried the sequencing: two exit-code tables, a consent
procedure, and the rule about which commands ask after a fresh agent install.
That file is loaded on every run of every command, so all of it was paid whether
the run branched on it or not — and `compress`, which dispatches nothing,
paid the most for the least.

Worse, two of those rules had been stated in more than one prose file and had
already drifted: `SKILL.md` said the agent-install question fires ahead of `fix`,
`test` and `execute`, and since `refactor` opens with a `fix`, a thread reading
`SKILL.md` and `refactor.md` would ask — while a reference
`refactor.md` never links recorded the exception saying it shouldn't. A rule
that lives in two files is a rule that will eventually disagree with itself, and
this one already had. Both rules are now branches in `entry.mjs`, with a spec
each.

It composes and decides nothing the three children decide; each keeps its own
contract and its own spec.

**Why entry refuses a feature's parent folder.** A cross-repo feature keeps
`feature.json` in the folder that holds the repos, and each repo's session is
meant to start inside its repo. One chief of staff backgrounded `claude --bg …
&` before its `cd`, so three sessions started in the parent and ran `/qoq
plan` there. Each session would have planned against the wrong CLAUDE.md and `qoq.config`.
The guard sits in entry rather than in the launch instruction because every way
of getting a session into the wrong folder still passes through entry. It
checks for `feature.json` and not a missing `package.json`, because `review`
and `feedback` legitimately run outside a repo.

**Why `entry.mjs` is injected rather than called.** SKILL.md runs it through
dynamic context injection (`` !`…` ``), so its output is already in the skill
text when the thread first reads it: one tool round trip fewer on every run, and
"once, at the head" stops being an instruction a thread can skip. Injection
aborts the invocation on any non-zero exit, which is why a missing or unknown
command is a `command` section on exit 0 rather than a usage error — it's a
question for the user, and the thread runs the printed line itself once it has
the answer. `$ARGUMENTS` sits in the body because a skill that uses `$0` no
longer gets its arguments appended, and the scope and flags still have to reach
the thread.

**Why `<skill>` is `${CLAUDE_SKILL_DIR}`.** The thread used to be told to pass
"this skill's absolute path" with nothing to read it from. Substitution gives it
the path literally — but only in SKILL.md, so references and agents keep
`<skill>` and every dispatch still carries it. Through `.claude/skills/qoq` the
substituted path is the symlink, which is why `usage-check.mjs`'s main-module
guard compares real paths: raw, it silently skipped its body and the spending
gate exited 0 having fetched nothing.

**Why the `npx` rule is a hook.** Prose says why; the `PreToolUse` hook in
SKILL.md's frontmatter makes it hold, including inside agents, since skill hooks
apply to every tool call for the rest of the session. The guard is
`scripts/npx-guard.mjs`, found through `CLAUDE_PLUGIN_ROOT`, because hook commands
get no `${CLAUDE_SKILL_DIR}`. A live probe (2026-11-22) showed what the docs
don't say: in the installed plugin, the variable is the plugin root (this repo),
and in a project skill (`.claude/skills/qoq`, symlinked or copied) it's the skill
dir itself. So the hook tries `skills/qoq/scripts/` under it, then `scripts/`. It
fails closed: if Claude Code ever changes that variable, every Bash call is
refused with node's "cannot find module", and that's loud. Until then it was
inline `node -e`, which needed no variable but couldn't be read or linted as
code. `tests/skills/qoq/npx-guard.test.ts` runs the command exactly as the frontmatter ships
it, under both layouts. It judges the commands
that run, not the text that mentions them, because a commit message quoting
`npx vitest` was blocked (learning record #80): quoted arguments, comments and
heredoc bodies are skipped, and what a shell would execute out of them isn't. It
splits commands with `agent-guard.mjs`'s own function. It has no exception for an `npx` the project's
docs give, either. An `npx` answer written down would be
one the hook never lets run, so it asks for a script that wraps it.

The same hook blocks `npm exec` and `npm x`, which are `npx` under another
name, and inline `node -e`/`-p`. That second rule is a speed bump, not a
boundary: a script written to disk and run with `node` still passes the hook. It
isn't pre-approved, though: since 2026-12-22 `allowed-tools` covers only the
skills' own `scripts/`, unquoted and quoted (the entry line is quoted), where
`Bash(node:*)` let a session run any script it had just written. What it stops is the reflex, the
one-liner reached for to parse a report, which bump.md now routes to the Read
tool instead.

**Why the hook refuses a glob over a plan.** Eval 71 read `cat <plan>/*.md`,
later milestones included, in every run, also after `execute.md` was reworded to
forbid it (2026-12-30). A rule a run ignores gets a gate, not more prose.

**Why the hook refuses the check run by hand, and doesn't run it itself.** In
three plugin `execute` runs (2026-11-19, 2026-11-21 ×2) the orchestrator gated
tickets with `npm run qoq:check | tail`, `npx qoq --check` or a hand-built
`npx qoq --check --json --skip-knip`, beside `check.mjs` calls in the same
session: prose alone didn't hold. Learning record #48 asked for the inverse, a
hook that runs the check before and after `fix`. No hook event marks a command
starting or ending, the check reruns at the top of every loop, and the scope,
the `ticket` form and `<skill>` are known only to the agent, so a runner hook
would guess all three and hand back hook feedback where the loop reads a digest.
Refusing the substitute is one regex in `npx-guard.mjs` and leaves `check.mjs`
the only runner. `check.mjs` spawns `npm run qoq:check` itself, outside the
Bash tool, so the hook never sees it.

By 2026-12-26 the hook had refused a check in 24 sessions over five projects,
often with the plan reads chained to it. The project rule `qoq.md` asked for that
very command and exempted a `qoq` run only in its last line, so the exemption now
comes first. It covers only the two check steps: `fix`, `refactor` and `bump`
make no stderr comparison of their own, and the ban on weakening the gate always
holds. The rule also says the hook outlives the run, and that `check.mjs` runs
the same `qoq:check`, or the refusal reads as a second definition of the gate. The
message prints the path it wants used and says nothing ran, because one `Bash`
call is refused whole. Rewriting the command instead was turned down: the hook
can't tell the full form from the `ticket` form.

**Why `allowed-tools` leaves some git and npm commands to prompt.** It
pre-approves what the commands run constantly. `git checkout` and `git restore`
aren't on it, because either one throws away uncommitted work with no undo, and
`bump`'s and `sheriff`'s single-file reverts are rare enough that a prompt costs
nothing. `npm install` and `npm ci` are approved bare only: `bump` reinstalls
after editing `package.json`, and `npm install <anything>` would otherwise
install a package nobody approved.

**Why "nothing that writes runs in parallel", not "nothing runs in
parallel".** The rule exists for attribution, "did _this_ change break it?",
and only a writer can muddy that. `review`'s two read-only axes always ran
together, which the old wording contradicted. `refactor`'s assessments stay
sequential for their own reason: each one reads the tree the previous left.

**Why the bumper starts at the repository URL.** `@ladamczyk/outdated` (run
through `qoq outdated`, so the skill never needs a second `npx`) already hands over each package's `repository`, so the changelog is one shallow clone
away — greppable, with real tags, instead of a search that has to find the right
repo first. `WebSearch` stays as the last rung for packages that ship nothing
readable there, not as the default.

**Why the agent frontmatter says what it says.** `qoq-bumper` and
`qoq-designer` set `omitClaudeMd`, because everything they act
on arrives in the dispatch or is read from code; `qoq-test-reviewer` doesn't,
because it judges specs against the house rules in `.claude/rules/`, which
reach it with CLAUDE.md. `qoq-architect` pins
`effort: high`, so a low-effort session can't quietly thin the contract every
ticket inherits. `qoq-developer` and `qoq-tester` cap `maxTurns` at 200: the
longest developer run measured was 122 turns (median about 35 over 24 runs); no
tester runs were on record, so it takes the same cap.

**Why the read-only tiers are what they are (audited 2026-10-21).** A tier only
moves on a measured difference, and none of these showed one:

| Agent               | Tier       | Tested against              | Quality                                                                                                                                          | Cost (median context tokens, wall time) | Decision                        |
| ------------------- | ---------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ------------------------------- |
| `qoq-test-reviewer` | sonnet     | opus, 6 cases × 3 runs each | 0/15 seeded defects missed and 0/3 false rejections on both tiers                                                                                | sonnet 60.6k, 10.8s · opus 76.5k, 21.6s | keep                            |
| `qoq-designer`      | sonnet     | opus, 2 cases × 2 runs each | both tiers: the one real smell found (Strategy, Record as the cheaper fix), zero findings on the clean scope, no low-confidence padding          | sonnet 77.5k, 14.0s · opus 90.7k, 25.6s | keep                            |
| `qoq-checker`       | haiku, low | 46 real runs, transcripts   | 0 of 159 digest locations dropped. 1 miscounted in-scope total (`haiku-4-5`); 0 errors in 29 `haiku-5-5` runs. `summarize.mjs` does the grouping | median 1.7k output tokens               | retired 2026-11-22: `check.mjs` |

The reviewer's cases are `evals/qoq-evals.json` 26–31, over
`evals/fixtures/test-reviewer`. Each seeded spec survives a mutant of the
implementation that the sound spec fails, so every defect is real. The cases are:
a missing criterion, a tautological `>= 0`, an `expect` inside a callback over an
empty filter, a mock asserted against itself, and a value pinned only by
`toBeGreaterThan(0)`. That last one was added when the first four didn't separate
the tiers, and it didn't separate them either. The designer's cases are 32–33.
Production agrees: 41 real sonnet reviews, of which 9 were rejections, each fixed
and then approved.

**What this doesn't prove.** The fixtures are one small file each, and every case
hit 100% on both tiers. That is a ceiling, not a margin. A harder fixture, such as
a multi-file ticket or a contract that diverges from the implementation, is what
would show a gap. Re-run 26–33 at both tiers whenever the reviewer's or the
designer's prose changes.

**No `effort` on the judgement agents.** Both tiers ran at default effort and hit
the ceiling, so raising effort has no measured headroom to buy. `qoq-architect`'s
`effort: high` stands on its own reasoning above.
`qoq-bumper` (3 runs on record) and `qoq-tester` (none) weren't measured, so they
keep their current tiers by default.

**Why `qoq-developer` has no `model`, not even as a safety net.** A model passed
at dispatch beats frontmatter, so a pin would never override a tier. But the
Agent tool takes only aliases, so a ticket rated for the session's own model goes
out with none and inherits it. A pin would silently downgrade exactly those
tickets, the hardest ones.

**Why retries resume rather than re-dispatch.** A fresh retry rebuilt everything
the agent already had. The developer re-read the ticket, the contract and every
file it had touched, about 35 turns at the median. The architect re-read the
same files at a dear tier and `effort: high` for an answer that usually
moves one contract. Resuming with `SendMessage` sends only the digest, verdict
or answer. Resume is the default, and it doesn't break anything: wherever
`SendMessage` is missing or fails, the retry falls back to the fresh dispatch
every retry used before. It isn't free: the resumed transcript is input on every turn, which costs
little while the prompt cache is warm, and it anchors the agent on its own last
attempt. That's the reason for each exclusion. A judge has to stay cold, a new
tier needs a new agent, and a changed ticket makes the old context misleading.
The fresh dispatch stays for two reasons: an agent can't be reached from another
session, and some hosts don't offer `SendMessage` at all.

**Why dispatches are unnamed rather than stopped when done.** A named
`qoq-developer` stayed an idle teammate after its commit, one per ticket (#38).
Stopping each one is a call per ticket the lead can forget; an unnamed dispatch
is still resumable by the id it returned, so resume costs nothing and nothing
lingers.

**Why the stats disclosure is printed by the script.** It was prose in
`SKILL.md`, describing the request body. Two problems: every run paid for text
that matters on the one run in a user's life where somebody is actually asked,
and a description of a payload can come to promise less than the payload sends.
`stats.mjs` now builds the disclosure from the same object it posts, and quotes
it literally. A spec asserts the two stay the same object.

**Why nested commands count too.** Most `fix`, `refactor`, `sheriff` and
`review` runs happen inside `execute`. Counting only the command the user typed
hid them, so the numbers said least about the commands that run most. Each inner
command now calls `stats.mjs` once when it starts, and only the head of the run
ever asks for consent. The payload is the same as a standalone run's, so the sink
can't tell the two apart. We accepted that: telling them apart would need a new
option in the sink's vocabulary and a deploy, and the goal was to count the runs.

**Why the plugin registers the agents (2026-12-25).** A script used to copy them
into each project's `.claude/agents/`. That wrote into the user's repo, needed a
digest manifest to protect edits, and left the first dispatch racing Claude
Code's pickup. A marketplace entry can list agent files by path, so they stay in
`skills/qoq/agents/`. The price is their descriptions, about 600 tokens, in every
session with the plugin on; no setting shows an agent only while a skill runs. A
manual install gets no registered agents and no guard. `SKILL.md` covers it in
one paragraph, since the README is never read by the agent running the skill. Skills install elsewhere through
`npx skills`, which carries no agents, so a second installer per host wasn't
worth it. `doctor` removes the old copies under the same proof the script used:
in the manifest and unchanged.

**Why tier remapping is Claude Code's env vars and not a qoq file.** A host
where `opus`, `sonnet` or `haiku` doesn't resolve once got an agent to ask,
move everything to Opus and save that to memory, which quietly inflated every
later run. Claude Code already resolves every alias through
`ANTHROPIC_DEFAULT_{OPUS,SONNET,HAIKU}_MODEL`, read from the settings `env`
block with local over project over user. It does that for subagent frontmatter
and for the Agent tool's per-call `model`, which takes aliases only. A qoq
mapping file could rewrite the installed agents' frontmatter but never a tier
passed at dispatch (`qoq-developer`, `qoq-scribe`), so resolution would end up
split across two places. What qoq adds is the part Claude Code can't decide:
naming the failed tier, writing a mapping only after the user confirms it, and
a cost warning. A mapping is written to the local or user file only. The
committed one is skipped because a provider's model id belongs to one machine,
and `env` there waits for workspace trust anyway. Requirement 3 of the original
ask (object entries, so effort could be added later) was dropped on purpose:
effort already has its own home in frontmatter `effort`.

**Why a tier that doesn't resolve isn't an execute attempt.** The ticket was
never tried. Counting it would spend the budget, and recording it would file a
miss against a tier that never ran. Escalating would be exactly the silent
dearer fallback this rule exists to stop.

## Future switches

**Why the CLI resolves them, not a grep.** Every `future.unstable_skill_*` twin
used to be one Grep over the config's source text, "never evaluated". That read
`// unstable_skill_agy_explore: true` as on, along with a key outside `future`,
the first of two duplicates, and nothing computed. A switch that turns on agy,
a tracker write or a scan nobody enabled is the worst way for an experimental
feature to fail. Not evaluating the file guarded nothing: the gate's own `qoq
--check` loads it through cosmiconfig on every run. So `qoq config --json`
prints the config exactly as that run sees it, and `future-flags.mjs` is the
one reader. Only a literal `true` is on. `consent.mjs` reads `stats` and
`learning` through it too, for the same reason: a commented-out `// stats:
true` must not count as a yes to sending anything, nor a commented-out
`// learning: false` as a no. The config is still
_written_ as source text; only reading moved.

**Why an old CLI means off, with no grep fallback.** A fallback would keep the
false positive for exactly the projects that haven't upgraded, and keep two
readers that can disagree. Off plus one notice fails safe: an experimental
feature that doesn't run costs a line; one that runs uninvited can write to a
team's tracker. The helper asks `qoq --help` before `config`, because an old
CLI takes `config` as a tool name under its default command and runs checks.
For consent the same CLI couldn't read an answer back, so `recordConsent`
writes it to `~/.claude/qoq/consent.md` instead of asking on every run.

## Handoffs

**What crosses between a script, an agent and the main thread has one format per
direction.** Scripts give agents plain text, one finding per line with a stable
prefix (`tool rule location message`). Agents give the main thread their closing
YAML block. JSON stays between machines: the CLI's reports, the check
marker. The line format is the one a model reads without
parsing, and Grep and Read's `offset`/`limit` can take part of it. JSON gives
neither. A CLI report is one minified line, so "read only the slice you need"
meant reading the whole file, and a capped digest group sent the fix loop there
for every location it hid. The drill-down (`summarize.mjs --only`/`--file`)
exists so nobody opens a report again.

**Why a comparison is a script, never a read.** Three places used to diff two
artifacts in the model's head: stderr entries against a baseline (developer,
tester, the milestone gate), `bump`'s findings against its pre-patch check, and
the next ticket against a milestone file whose Logs grow with every
transition. Each rule was already stated exactly in prose, which made each one a
script: `stderr-new.mjs`, `check.mjs --baseline`, `ticket-brief.mjs`. A
mechanical diff done by a model costs both reports' tokens on every run and is
the one kind of judgement nobody re-checks.

**Why the bump baseline keys on tool, rule and file, and dies with the CLI.** A
patch moves lines, so a line in the key would call every moved finding new. The
file sits in the report dir with the rest of the CLI's output. A patch that
upgrades `@ladamczyk/qoq-cli` replaces that directory, and the gate then refuses
to run (no verdict) rather than take a new baseline, which would quietly bless
that patch's own findings.

**Why `--union` reads git, not the plan.** The milestone gate's scope is what
the tickets changed. A developer's `files` can differ from the plan's **Files**
list, and the commits are the only record that survives a compaction.

**Why a green return is the block alone.** The main thread branches on the YAML
and never acts on the prose ahead of it, but it carries that prose for the rest
of a plan run. Prose stays where the next step reads it: a developer's handoff,
which briefs the next tier, and a finding's own evidence fields.

**Why the compaction hooks sit on the `qoq` marketplace entry.** `qoq` and
`qoq-fullstack` are both this repository, so anything in `hooks/hooks.json` loads
once per plugin, and every `qoq-fullstack` user got each compact note twice. Only
the module stays there, because a marketplace entry can't name it, and it checks
which plugin it runs as.

**Why the main thread is built to be compacted rather than kept small enough.**
A plan run outlives any context window it starts in, and the model can't run
`/compact` itself. So the files are the state and the context is a cache:
`ticket-brief.mjs` rebuilds everything a dispatch needs, a `SessionStart` hook
with matcher `compact` points a compacted session back at it, and a compaction
anywhere loses no progress. It does lose rules: Claude Code re-attaches only the
first 5,000 tokens of an invoked skill, and `SKILL.md` renders at about 7,500. So
its standing rules and agent rules come first and the two lookup tables last, and
the hook sends the session back to both `SKILL.md` and `execute.md`. It reads the
file rather than re-invoking the skill, because an invocation re-runs entry and
counts another run. The 70% offer is a courtesy on top of that, not what
makes it safe. It fires only at a commit (a ticket's, or a milestone's delivery,
which is committed for exactly this reason), the two moments with nothing in
flight, and it is measured against the auto-compact window, not the model's full
window, because on a 1M model 70% of the full window is past the point where
auto-compact already ran. A window the user set wins over the default: the env
variable, then `/autocompact` or `autoCompactWindow` in local, project and user
settings. The `--autocompact` launch flag is visible to no hook, so it's missed. Hooks get no context figure, so it reads the last
assistant turn's `usage` from the transcript, and anything it can't work out is
silence: a missed offer costs nothing, a wrong one stops an unattended run.

## `fix`

**Why it loops.** Fixes cascade: Prettier reformats a file and ESLint now has an
opinion about it, a Knip-driven deletion makes another export unused. One pass
hands back a "fixed" tree that fails the next check.

**Why the loop head is a script and not a judgement call.** A stale digest read
as current would make the command declare PASS over code nothing checked.
`scripts/reports-current.mjs` is an mtime comparison — far cheaper than the
tools, and it's what makes the loop head safe to call five times in a row
without five full tool runs.

**Why a scoped `fix` still runs the whole check, except a ticket's.** `--check`
takes no paths, so scope is a property of the verdict rather than the
invocation: the command runs the full check and reports on the files it was
asked about. That's affordable once. It wasn't affordable on every ticket of a
plan: a repo-wide run per ticket took about three times as long as a scoped
one here (87s against 27s), and every
finding it bought outside the ticket was discarded. So the ticket form runs
`staged --json` over the ticket's files, which writes the same reports. The
project's `qoq:check` stays the source of truth by having its flags forwarded,
and a flag `staged` can't take is no verdict, not a quietly different gate.
So is a qoq-cli older than 6.4.1, the first with `staged --json`: falling back
to the full run would have kept old projects slow without telling anyone, and
the upgrade is one install.
Nothing is lost: JSCPD and Structurelint ignore the file list and still read
the whole repo, and the milestone gate is still the full `qoq:check`. The ticket
form never runs periodic tools, which `staged` doesn't take, so only knip is
dropped. The other scoped callers (`test`, a hand-run
`fix <files>`) keep the full run, since they run once rather than per ticket.

**Why Knip is the one tool with an opt-out.** Every other tool answers a question
about the file in front of it, so scoping the verdict (by `staged` or by
reading the digest) is exact. Knip answers a whole-repo question — is this export reachable — which the
digest can attribute to a file in scope but cannot recompute for a scope. That
makes it the only tool whose verdict depends on code that isn't written yet, and
`--skip-knip` exists for exactly the callers that know it isn't: `execute`
mid-milestone. The narrower alternatives were considered and don't work — a Knip
ignore list would have to be maintained per ticket and would outlive the plan,
and reading the finding and deciding to ignore it puts the judgement on the
thread most primed to accept the deletion.

**Why the skip deletes `knip-report.json` rather than only passing the flag.**
`summarize.mjs` reads each report off disk by name, unconditionally. A skipped
run leaves the previous full run's report in place, so the digest would carry
Knip findings computed against a tree several tickets old — the skip would appear
to work while making the false positives worse. Deleting the file is also what
keeps `reports-current.mjs` honest, since its oldest-report rule would otherwise
call the whole set stale on every loop.

**Why `fix` doesn't delegate the fixing.** A lint fix is a mechanical
single-file edit that has to be attributed to the tool that reported it.
Dispatching an agent per finding costs more than the fix and blurs that
attribution.

## `refactor`

**Why assessments 1–3 and every apply run in `qoq-refactorer`.** At a milestone
gate the refactor is the main thread's biggest read: the whole union of files
three times over, plus `ponytail-review`'s text loaded again every milestone. In
an agent none of it reaches the thread that has to carry the plan, and
`ponytail-review` is preloaded once per dispatch with `skills:`. The approvals
stay on the main thread, because a subagent can't ask, so the agent stops on
each assessment's findings and is resumed with the answer. Assessment 4 stays a
main-thread dispatch because agents can't dispatch agents. The designer's
return goes to the refactorer, which reads the one write-up it applies.

**Why a confirmed smell is followed past the scope.** The transcripts of 109
designer runs (2026-12-06 to 2027-01-01) had about half return nothing, and most
of the rest named a local fix. The scope is the files one milestone touched, so a
copy elsewhere was found only by luck: in a 30-file fixture the old designer missed
a drifted fee table in both runs, and the new one found it in both. Following
starts after the smell is confirmed, so a clean scope costs what it did.

**Why the designer now opens the write-up.** Until then no designer, refactorer
or architect run had ever opened one. The hazard was reading it _before_ the scan;
after the smell is fixed by what the code shows, it can only say whether the
pattern fits. That is the architect's post-citation read, moved here.

**Why the light form keeps the pattern's name.** The designer chose a `Record` or a
union nearly every time and wrote "no pattern", and the plan recorded "A4: 2
advisories". Users approved Strategy and never knew. The name goes last in the
line, as a label: success is better-shaped code, not more patterns named.

**Why assessment 4 alone can be skipped.** A scope of docs or translations has no
shape, and those runs could only return `none`. The other three still read prose
and config for duplication, conventions and things to delete.

**Why there is no MCP server or knowledge base for patterns.** All 109 runs read
the index, so finding the catalogue was never the problem. Plain files also behave
the same offline.

**Why assessment 4 is this skill's own agent rather than an external lens.** The
general-purpose design-pattern reviewers teach the Java-shaped GoF forms, and a
TypeScript codebase reaching for `AbstractFactory` when a discriminated union
does the job is a worse outcome than no assessment at all. The catalogue in
`assets/patterns/` answers every pattern with what the language already gives
you first.

**Why the pattern catalogue is split by stack rather than merged.** The base
table's smells are about how code is shaped and hold in any file; React's exist
only because there is a render loop. Merged, every scan of a server directory
would read nine rows about prop drilling to reject them, and the framework rows
would keep growing as stacks are added. Split, the designer reads the base plus
at most one more, chosen from the files it was actually given.

**Why the stack is detected from the scope's files rather than `package.json`.**
A React project has server modules, jobs and scripts, and `refactor` is usually
pointed at one directory. A dependency list would put every one of those scans
in the React table — right about the project, wrong about the scope, and wrong
in the direction that produces findings nobody can act on.

**Why nine React write-ups and not twenty-one.** The commonly listed catalogue
mixes patterns with principles: DRY, KISS, SOLID and Separation of Concerns
propose no specific edit, and assessments 1 and 3 already argue their side.
HOCs and render props are the pre-hooks answers to problems custom hooks now
solve, and Atomic Design moves files without changing behaviour. They are named
in the React index with what to reach for instead, so nothing is silently
unmappable, but a write-up for each would be a catalogue that argues for
patterns nobody should apply.

**Why the scope default is `qoq.config.js`'s `srcPath`.** The project already
declared what its source is and every other qoq tool respects it. Re-deriving it
would be a second answer to a settled question.

**Why the assessments are ordered cheapest-first.** The judgement-heavy passes
at the end then look at a smaller, already-deduplicated tree.

## `bump`

**Why the bumpers run in parallel.** They read changelogs and grep, and edit
nothing, so attribution — the reason writers run one at a time — isn't at
stake. The plan can't be shown until every one is back, so serial dispatch
only added wall-clock time. A failed one is reported, not retried higher,
because a dearer retry is silent spend on a package the user may exclude.

**Why re-cutting a failed patch never needs re-approval.** It changes how the
approved bumps are sliced, not which ones were approved. The cost is many more
validate cycles than one grouped patch, which is the trade: the alternative is
skipping fourteen good bumps because a fifteenth was bad.

**Why `bump` runs `qoq scan` at all.** The CLI already sends people to `/qoq
bump` when `scan` finds something, and before this `bump` only read the
outdated report, so a vulnerable package with nothing newer in range never made
the plan. `scan` stays out of `--check` because it's a network call with no
throttle. `bump` is already on-demand, so the cost lands where someone asked
for it.

**Why the parent bump comes before an override.** A newer parent that already
depends on the fixed version is a combination its author released and tested.
An override forces a version under a parent that never declared it, which is
the usual way overrides break things at runtime with nothing failing at
install. Scoping the override to the parent and keeping it inside the parent's
declared range limits that, but doesn't remove it, so it stays the fallback.

**Why the periodic sections are advisory in the digest.** `outdated`,
`check-engine` and `check-target` run periodically, so their sections are
printed as advisory: they never count toward `totalFindings` and never appear
in `--flat`. A throttled period that expires mid-change would otherwise show
their results as new findings the gate has to answer for, when nothing in the
change caused them. `bump` still plans from `outdated-report.json`.

**Why `npm view` only for declared ranges.** `outdated-report.json` already has
`current`, `latestInMajor` and `latest` for every direct dependency, and the lockfile
already has each installed parent's declared ranges. Asking the registry for
either again is a second, possibly disagreeing, answer to a question already
answered. What neither holds is the range a release that isn't installed
declares, and that's the only thing that proves a parent bump fixes a
transitive finding. One `npm view` of `latestInMajor` answers it, and that's
the target the minor/patch group already plans, so a security fix and an
ordinary update never disagree about where a package goes.

**Why `via` carries both `direct` and `parent`.** They answer two different
questions. `direct` is what `bump` can edit, the name in a `package.json`.
`parent` is what a scoped override is keyed on. They're the same only one level
down. `manifest` comes along because in a workspace the `direct` to bump is
declared in the member's `package.json`, not the root's.

**Why existing overrides are tested after the bumps, not stripped first.** An
override nobody re-checks outlives its reason: the parent ships the fix and the
pin keeps holding the tree back. Stripping them all up front and re-adding the
needed ones would catch that too, but a red patch would then have two possible
causes, the bump or the missing pin. Testing each one alone, once the bumps are
green, keeps every failure attributable. Only those in the chosen packages'
subtree are tested, because removing any other re-resolves a part of the tree
the user didn't pick.

**Why validation compares against a baseline.** "`qoq fix` green after every
patch" assumed a clean project. With existing lint debt, green can't be reached
without fixing code the bump never touched. An eval run on the fixture, which
starts with three findings, showed what happens next: the agent ran `qoq fix`
once, saw findings in untouched files, and quietly stopped running it. A
baseline keeps the check running on every patch and keeps the patch's edits
its own. `test` and `build` don't get one: a red suite before the first patch
can't attribute anything, so it's a precondition like the clean tree.

**Why dropping an override needs both a clean scan and green validation.**
Overrides aren't all security. A pin for compatibility or deduplication has no
advisory to clear, so a clean scan alone would drop it, and the breakage would
show up later with no obvious cause.

**Why the scan is opt-in.** Planning from `qoq scan` pulls in a lot at once:
OSV lookups that need the network, transitive fixes proven with `npm view`,
override suggestions, and override-removal testing after the bumps. That's all
new and still settling, so it's off unless asked for, with `--scan` for one run
or `future.unstable_skill_bump_with_scan` for a project. Off is exactly the
pre-scan behaviour: the outdated report alone. The plan says the scan is off,
because a plan with no vulnerabilities in it would otherwise read as a clean
bill of health.

## `plan`

**Why a plan is a directory with a file per milestone.** The single-file plan
grew to well over a thousand lines on a six-milestone run, and every resume
read all of it to find one milestone's tickets. The archive step that kept it
bounded moved delivered text into a second `.completed.md` file, so the history
of one milestone lived in two places and the plan a person opened was
half-missing. Splitting by milestone matches how the run already works: the
orchestrator needs the index and the one milestone in flight, and a person
reviewing the plan reads the table, then opens the milestone they care about.
Tickets stay inside their milestone file rather than one file each — the
milestone is the unit the gate runs over and the Contracts are shared at, and
per-ticket files would only add links to follow.

**Why nothing moves at delivery.** With one file per milestone, moving text no
longer shrinks anything an agent reads, so the archive move had no job left.
The Outcome block goes at the top of the milestone file, and the index row
flips. Status lives in exactly one place per level — tickets in milestone
files, milestones in the index — because a count copied into the index is the
copy a crashed run leaves wrong.

**Why the old single-file layout is refused rather than read.** Every plan in
that layout was delivered or waiting on sign-off when the directory layout
landed, so a compatibility parser in `execute`, `replan` and the progress hook
would have been permanent code for no live plan. A breaking change with a
one-line stop that names the file is cheaper than two layouts kept in
agreement.

**Why ticket fields are split into spec and Execution.** No field was dropped —
each one has a reader. But a person reviewing a plan wants the Files, Context
and criteria, and met the estimator tags, tier and Log first. The split puts
the spec on top and the orchestrator's bookkeeping under `#### Execution`,
and nothing under that heading reaches a developer's dispatch except Suggested
cases, which `ticket-brief.mjs --dispatch` prints.

**Why an external interview skill instead of `plan` asking its own questions.**
`plan` could ask. It would ask badly: one question at a time, in the order the
decomposition happened to need them, from a context already full of the plan it
is trying to write. `grilling` works a design tree in rounds — the whole frontier
of questions whose prerequisites are settled — which is a different algorithm,
not a politer version of the same one. Writing that into `plan.md` would be
re-implementing a skill the user can install, and paying for it in every local
run's context whether the requirements were vague or not.

**Why `domain-modeling` runs inside the grill, and why its files are the
user's.** The grill settles terms and decisions and then forgets them; the next
plan re-litigates the same vocabulary. `domain-modeling` writes them into
`GLOSSARY.md` and `docs/adr/` as they crystallise, and `tdd` already tells every
developer to read exactly those files — so the plan produces what its tickets
consume. Pocock ships the pairing as `grill-with-docs`, which isn't in the
plugin's published list, so `plan` composes it from the two skills that are.
ADRs are a person's recorded decisions, so `qoq-scribe` treats `docs/adr/` as
human-owned rather than migrating it into its index; a missing `domain-modeling`
is a reported skip rather than a second question, because `grilling`'s own
missing question already offered the same plugin.

**Why the plan stages them and `execute` applies them.** Writing straight into
the root left `GLOSSARY.md` and new ADRs uncommitted from approval until
delivery, which can be days, or forever for a plan that's never run. Staged in
the plan directory, they travel with the plan they describe. The user still
reviews them at approval, so applying them doesn't ask again. They land as their
own `docs:` commit, so vocabulary doesn't hide inside ticket 1's code, and a
header field marks them applied, because a resume has no memory. ADRs stay
unnumbered until they're applied, since two plans staged side by side would
otherwise both claim the next number. A term that clashes on merge is asked about
instead of overwritten, because developers read the root and code may already
rely on the old meaning.

**Why the skill invokes `grilling` and not `grill-me`, which is what a user
types.** `grill-me` sets `disable-model-invocation: true`, so it never appears in
the available-skills list a model resolves against and cannot be called from
another skill; its entire body is one line handing off to `grilling`. A check
written against the name the user knows would report it missing on every machine,
including the ones where it's installed — a silent downgrade that looks like a
correct negative. This is worth restating if the mattpocock plugin ever
restructures: the rule is _look for the skill Claude can invoke_, not the one the
human types.

**Why the grill runs before `Explore` rather than after decomposition.**
`Explore`, the decomposition and the estimator all reason from the requirements,
so a gap still open when they start gets reasoned from three times, three
different ways. Running the interview afterwards would mean re-deciding work
already sized. The one-ticket stop stays ahead of it because it's a single cheap
read and it's the one answer that makes the whole interview pointless.

**Why the subsystem stop stays downstream of the grill.** "These are two
unrelated things" is usually a conclusion the questions reach, not something
visible in the requirements as handed over. Moving it up would ask it of the
version of the requirements least able to answer it.

**Why the architect is an agent rather than a pass on the main thread.** The
argument for main-thread was that the requirements, the grill's answers and
`Explore`'s output are already sitting in that context. It's wrong twice. That
context is _cluttered_ rather than clean — a grill transcript full of discarded
branches, plus the skill's own references — and high-volume reading in the
orchestrating context is the exact thing dispatching exists to avoid. The design
also needs the architect to be able to say "I don't know", which is only
meaningful from a reader that hasn't already absorbed every assumption the
planning conversation made.

**Why `Explore` wasn't just widened instead.** It locates; it doesn't audit — by
its own description it reads excerpts rather than whole files. Widening it to
read deeply would make every plan pay a deep read of everything it found, which
is the opposite of what makes a fan-out cheap. Both agents earn their dispatch
precisely because they're different jobs: `Explore`'s breadth is what keeps the
architect's depth targeted.

**Why the architect is pinned to `opus`.** Most other agents do
one bounded job whose blast radius is its own report. A design error doesn't stay
where it was made: it becomes a contract, and every ticket in the milestone is
written against it. This is the one place in the pipeline where a cheaper tier is
a false economy paid for by everything downstream. It used to inherit the
session's model, so a plan started on a cheaper session got a cheaper design.
The pin works both ways: a session on a dearer model designs on `opus` too.

**Why it designs with `codebase-design` preloaded.** A Contract is read by every
ticket in the milestone, so its words have to mean one thing; `codebase-design`
is a fixed glossary for exactly the words a Contract uses — interface, seam,
adapter, depth — and its interface is wider than a type signature, which is the
width a Contract needs. It's preloaded through `skills:` rather than read by path
for the same reason `tdd` is: the resolver that builds the available-skills list
finds it, and nothing here parses the plugin cache. Missing is a reported gap,
not a stop: the architect works without it, only less consistently worded, and
an unresolved `skills:` entry is silent — so the agent, which can see its own
context, is the one that says so. `DESIGN-IT-TWICE.md` is ruled out because it
spawns parallel sub-agents, which the architect can't and the pipeline forbids.

**Why it checks its Contracts before returning.** The retros on record blame
about twenty lessons on a Contract, and about half of those contradicted something
the planner could already read: a field optional where the Goal required it, a
rule against an existing spec, a status with no outcome, an export nothing
imported yet. The files are in the architect's context by then, so the check is
one pass and few new reads. A second, cold verifier would re-read most of them for
the same answer. The main thread runs the same check on a Contract it changes. In
one plan the architect returned a field as optional, the plan made it required,
and about a hundred fixtures would have stopped compiling.

**Why an uncovered case is an Unknown even when the answer looks obvious.** With
the check alone, a replayed design settled what `staged` and `--warmup` do without
a formatter, and overrode an exit code the user had already settled. Both choices
were reasonable, and neither was the architect's. It recommends, and the Contract
says **open** until the user answers.

**Why it looks for missing Contracts as well as wrong ones.** The check above
only sees what was written. In a replay, the design priced every state of a refund
and never asked what happens when a rider's refund races the automatic one. The
five questions (failure, concurrency, security, rollout, visibility) are
asked of what the work calls, writes or ships, so a pure function answers none of
them. The check prints nothing of its own, because a list of "n/a" lines would be
copied into tickets.

**What comes from [ECC's `architect`](https://github.com/affaan-m/ECC/blob/main/agents/architect.md), and what doesn't.**
A rejected option gets one line, because a developer who doesn't see it reopens
the choice. A promise of speed or scale needs a number and a baseline: the
parallel-CLI plan had neither, and its small gain was only found by a developer's
side run. Its checklist is cut to what `plan` doesn't already cover, and
concurrency is added. Three of its eight anti-patterns are kept as tests of the
architect's own design; the ladder and the pattern rules cover most of the others,
and "analysis paralysis" gives nothing to check. Its closing remark is kept
without "confident scaling", which asks for a system where the job is an
interface. Its principles, pattern lists and scaling tiers stay out for the same
reason, and backup belongs to the project, not to a feature.

**Why it reads pattern indexes but not the write-ups.** `qoq-designer` already
names the hazard — pattern documentation is persuasive by construction, and an
agent that reads the Observer write-up before scanning starts seeing Observer
everywhere. That hazard is strictly worse at design time, because at refactor
time there is real code to falsify a pattern against and at design time there is
nothing at all. An architect scanning with the catalogue open produces a
Factory-Strategy-Observer cathedral for a CRUD endpoint.

The post-citation read is what keeps the catalogue from being unreachable rather
than merely un-loaded. Once a pattern is named against a `file:line` smell in
code that already exists, the candidate is fixed and further reading can only
falsify it, not widen it — so the write-up is safe to open at exactly that point,
and useful, because it's the thing that can say "this doesn't fit". That's the
move `qoq-designer` makes too, under a citation the reading can't revise.

**Why the architect's pattern advice is a Risks entry.** `plan` already copies
Risks into the ticket's `Context`, so the developer gets the locations, the form
and the write-up's path without a new field. The developer never read the
catalogue before, and a shape is cheapest to choose before the code exists.

**Why a criterion has a shape, not only a phrasing.** Seven retro lessons
(ticket-context, contract and decomposition, qoq 7.2.0–7.4.0) had criteria
that were assertable but were still asserted wrong. Each lesson below drove
one row of the table:

- Two joined claims got only one of them asserted.
- A `toContain` on a translation key passed for a sibling key that shared its
  prefix.
- A version literal broke on the next release.
- A criterion needed the hash of its own commit, which only exists after the
  gates.
- A "must not contain" check matched text elsewhere in the output.
- An absence had no spec file to land in.
- The evidence lived outside `Files`.

Each project's own lessons already reach its next plan, yet these recurred
across projects. That's why the shape sits in `plan.md` and isn't left to
retros. `qoq-test-reviewer` was not changed. Its "every criterion has an
assertion" rule already rejects a two-claim criterion with only one assertion
(eval `test-reviewer-two-claims-one-assertion-rejects`), so the table stops the
defect at plan time and the gate stays a backstop.

**Why a criterion has to be able to fail.** Thirteen lessons (qoq 7.8.1–8.3.0)
had criteria that were shaped correctly and still passed wrong code (#56, #93,
#96, #97, #105, #106, #108, #109, #124, #126, #128, #132, #134). A refusal
passed because the fixture could never have succeeded. An absence passed because
the probe could not see the thing. A selection rule passed on a sample that two
patterns matched, and a hardening ticket's criteria already passed on the old
code. It is one defect, so `plan.md` states one principle with a few rows rather
than a rule per lesson. The developer's breaks and the test reviewer's "every
stated behaviour is exercised" test the same thing later, but both can only work
with the criteria they were handed: a missing never clause has no spec to break.

**Why a criterion covers every choice.** Fifteen lessons (qoq 7.6.0–8.3.0,
learning records 49, 58, 60, 67, 73, 75, 83, 87, 91, 94, 112–115 and 131) had
criteria that could fail and still left part of the behaviour unasserted. A
Context named an order or an add-or-replace choice that no criterion checked. A
check sat on a path real argv never reached. A layout criterion said "fits the
viewport". #94 came after the architect's closed-set check had shipped: the
architect gave every value an outcome, and nothing turned the outcomes into
criteria. So the rule sits where criteria are written, not in the architect, and
is stated once as a principle with a few rows.

**Why the integration surface lists what resolves or overrides a setting.**
Two retro lessons in a row (ticket-context, qoq 7.2.0) came from framework
behaviour the ticket never read. One was a lint plugin that resolves a
dependency by naming convention, so a rename broke a link nobody had written
down. The other was a setting used as a safety boundary that a nested config
could override. Both are what the architect is already for: integration
problems found on the page instead of one ticket at a time. A positive
criterion can't catch a bypass, because the boundary holds in every spec that
doesn't try to get around it. Only a negative criterion does, which is why each
reachable override of a safety boundary becomes one. Two limits keep tickets
from filling up with specs for paths that can't happen. Only reachable
overrides count, and only for safety boundaries. Any other setting gets its
resolve and override mechanisms listed as context, not as specs.

**Why a grant to an unattended process is checked at plan time.** Three retro
lessons (contract and decomposition) came from the same place: plans that gave
a CI job or an agent tokens and tools, which then needed security rework after
the tickets had shipped. `qoq-sheriff` reads code, so it sees a grant only once
the grant is written, and by then the slicing that would have kept a secret away
from untrusted code is already committed. An over-grant also passes every
positive spec, because nothing a spec asserts needs less than it was given.
That's why the architect names the minimum, every wider grant has to name the
criterion that needs it, and each grant gets a negative criterion one size up.
A grant is also enough to dispatch the architect on its own, because the
smallest plans are the ones most likely to be a one-line grant change. The
trust-level split fires only when a secret would share a process with generated
or third-party code. Children inherit the environment, so that's the one case
where no in-process measure helps. Any other difference in grants is a Risk and
a criterion, not a new ticket.

**Why UI work gets mockup questions, a plan-time render and ported CSS.**
Three retro lessons from one run (learning records 39, 40 and 42) cost two
rejected visual gates and a full replan. Tickets described the mockup's layout
in words, and the delivery drifted from it. The mockup's phone-width rules
worked on one of four pages, and nobody rendered it at that width until the
user rejected a gate. Visual sign-off happened only because the user asked for
it. Each fix sits where the failure began. The grill asks about the mockup,
because the user knows whether one exists and the plan doesn't. The render
happens at plan time, because a broken mockup is a design question, and as a
ticket it gets ported faithfully and rejected. Tickets quote the CSS and assert
computed values, because a criterion that checks an element exists passes any
layout. The render runs on the main thread, not in `qoq-architect`, which has
no browser tool and needs none for anything else. The breaks join the
Unknowns because they're the same kind of thing: a question only the user can
answer, which an invented answer would hide.

**Why visual sign-off is a recorded field rather than a gate that always
runs.** Most milestones ship no UI, and some UI milestones have no mockup to
compare against. A stop the user didn't ask for is noise they learn to wave
through. Asking at plan time and writing the answer on the milestone makes the
stop the user's own decision, and `execute` reads it without having to guess.

**Why only `review` tickets stop, and why plan sets the tag.** A stop on every
changed page asked the user to confirm things a screenshot settles by itself:
two cards now side by side, or a list now in the order asked for. Those
confirmations became the noise the paragraph above warns about. What makes a
page worth the user's eye is the request, not the diff. "Side by side" has an
answer the agent can check, and "more premium" doesn't, so an agent's yes on
it would be invented. The tag is set at plan time, where the user sees it and
can flip it, instead of being judged mid-run where nobody sees the call.
`execute` can only move a tag toward the user. A tag that could be downgraded
mid-run would hand the decision back to the agent after the user approved it.
Screenshots are still taken for `obvious` pages because the agent's check needs
them. It's showing them that costs the user's attention. A request with no
mockup is judged against the ticket itself, so a small layout change gets the
same gate without anyone drawing a mockup for it.

**Why plan-time verification is a rule and not a retro lesson.** Five retro
lessons (contract and ticket-context, qoq 7.2.0 to 7.4.0) recurred across
projects, though each project's own lessons already reach its next plan through
`estimate.mjs --lessons`. A per-stack lesson doesn't carry to a new stack, so
the general form lives in `plan.md`. Each case is a statement no gate checks
before a developer depends on it. A command in a criterion is never run before
the red beat. A checker passes its own fixture and floods on the real corpus.
CI phases pass one at a time and break in order. A tolerance flakes on a source
nobody named. A tool claim is plausible on the page. Running or quoting it costs
the planner one call. Missing it costs a ticket's three attempts. A premise the
planner can't reach is marked **unverified** rather than dropped, and its ticket
leads with the criterion that tests it, so the first spec settles it. Each
one is listed at approval, the one beat where the user can vouch for it. The
architect flags these too, since it reads the contracts that rest on them. A
dependency behaviour it was asked about is never left out of its return, since
silence reads as verified. Two
domain-specific records, DB isolation and cross-repo version sync, are this rule
too.

**Why a Contract is checked against reality.** Sixteen lessons (qoq 7.7.0 to
8.3.0, learning records 54, 59, 63, 69, 86, 95, 98, 99, 104, 107, 111, 122, 123,
125, 129 and 130) had plans that read well and were wrong on contact. Several
came after the check and the five questions had shipped, so those rules were
sharpened rather than joined by new ones. A value was assumed: a 200 that was a
201, a limit the installed dependency treats differently, a fixture the
production write never stores, a CLI that behaves otherwise under the product's
mounts. Or a gap was found and stayed a sentence: a transaction, a failure
class, a security setting or a removal marker with no criterion never reaches a
spec, so the gaps are rows in the choice table. What can be read is checked by
the architect too. What has to be run stays in `plan.md`, because the architect
only has Read, Grep and Glob. Abuse cases are written before dispatch for a
security-sweep ticket because the sweep otherwise finds them after the code is
written. A refusal ordered before its caller's fix leaves a milestone that
breaks its own caller.

**Why `Files` come from a per-ticket search and not from the architect.** Five
more retro lessons (ticket-context, qoq 7.3.1 to 7.4.0) recurred across projects
for the same reason as above. Each was a file nobody searched for: a path an
advisory cited after the code had moved, a copy outside the remembered call
sites, a spec asserting the old output or the absence of a re-added link, a spec
pushed over `max-lines`. The architect's Integration surface already lists the
callers of what changes, so the search starts from it rather than repeating it.
But the architect runs once per plan, may be skipped, and doesn't see a ticket's
criteria. The cited path, the "no copy remains" claim, the old output and the
line cap only exist once the ticket is written. So the search runs per ticket in
Phase 3. A hit that pushes a ticket past five files splits it rather than being
dropped, because a dropped hit is the missed file again.

**Why the search steps name the kind of change, not the artefact.** The steps
first named links, headings and types, and thirteen later lessons
(ticket-context, qoq 7.6.0 to 8.1.0) showed them read too narrowly: a renamed
function, a changed option list and a spec asserting the whole set matched none.
A search for the name alone also misses the prose describing a removed concept
and the consumer only the compiler knows, hence the prose forms and the type
check. What a ticket needs without changing it (a mock stand-in, a second tool's
config, the page a browser journey proves) is in no search for the old name, and
a developer who finds it missing hands back. A copied mock block is banned
because duplication detection scans specs, so it fails the ticket's own gate. An
allow-list or a claim list written from memory is the same miss one level down.

**Why the skip is one conjunction and not a judgement call.** A skip has to be
decidable from what the main thread already holds — the requirements and
`Explore`'s findings — or it's a guess about a pass being guessed away. Single
existing module, no invented shape, no new dependency: that's the plan whose
design output would have been three "none"s, and it's the same plan whose
`Contracts` will legitimately read `none`. Any doubt dispatches, because the cost
of a needless architect is one agent round and the cost of a missed one is
distributed across every ticket as scope nobody planned.

**Why the slicing rules are copied from [`to-tickets`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-tickets), not invoked.**
It sets `disable-model-invocation: true`, so only a user can run it. Two of
its rules fill a gap `plan` had, because nothing said how to cut the work. A
horizontal slice passes every gate and delivers nothing until the last layer
lands. A prefactor folded into a feature ticket mixes a no-behaviour change
with a behaviour change, so neither can be asserted cleanly. Its third rule,
expand → migrate → contract for wide renames, was tried and left out: the
five-file limit already pushes a wide rename into that shape, as eval 68 shows,
so the extra rule paid for nothing. Two more of its choices are left out on
purpose. Tickets with no file paths would break the scope check, and its
tracker publishing and "quiz the user" step are `--tool` and approval here.

**Why the same change in two places is planned as one helper.** "Prefactor
first" covered blocks that already matched, not an edit that makes two siblings
match. Developers pasted the block twice and JSCPD failed the ticket at Gate 1,
across projects (learning records #27, #32), even though each project's own
retro lessons reached its next plan. Naming the helper and its file in Context
makes the extraction the ticket's scope, not a remediation's.

**Why markup handling gets a choice and a one-attempt cap.** Record #8: a
hand-written filter kept burning attempts. The prompt, an existing parser or an
output check each move the problem somewhere it's already solved. The cap is a plan-side field because the budget is otherwise fixed at
execute time and only the planner knows the ticket has this shape. A capped miss
asks the user to re-scope rather than escalating, since a bigger model writes the
same filter.

**Why scenarios sit on the milestone and aren't just duplicated criteria.** The
obvious objection is that acceptance criteria are already assertions, so writing
journeys too writes the same thing twice and the copy rots. It doesn't, because
neither altitude can express the other: a criterion is one ticket's assertion, a
scenario is a user journey spanning tickets. Nothing in the plan file held the
second, and a milestone's whole claim is that it's independently shippable —
which is a statement about journeys, not about assertions. They're written in
Phase 1 rather than Phase 2 because they're a requirements artifact in the user's
language and the direct output of what the grill settled; the architect then
_consumes_ them, which is the right direction. And they earn their place with no
e2e consumer at all: they give acceptance criteria a parent to be derived from,
which is the cheapest available guard against an invented criterion.

**Why prose and not Gherkin.** The intended consumer is a model, which needs no
formal grammar. Real Gherkin in a plan file invites someone to point Cucumber at
it, and then it wants step definitions and a runner nobody asked for. Bolded
keywords keep it greppable without inviting any of that.

**Why `--tool` is a flag on `plan` and not a command of its own.** A separate
`qoq export` would be a fourth surface with its own discovery, its own scope
grammar and its own approval. The export is one beat that only ever happens right
after an approval, so it lives where the approval is. If it ever grows a
re-export-the-changed-ones mode, that's the point to reconsider — the
**External** field already makes it re-runnable.

**Why the trackers are experimental, and switched per project.** Only `local`
has evals behind it; the Jira, Linear and Trello paths run against MCP servers
nobody here has exercised end to end, and they write to people's real trackers.
So each needs `future.unstable_skill_plan_<tool>: true` in `qoq.config` — a
project's decision, checked in — and the `--tool` flag alone is never enough.
It's checked before the grill, not at the export beat: a stop after approval
would spend a whole planning session to find out. `execute --source` imports from
the same trackers through the same untested servers, so it sits behind the same
switch — one decision per tracker, both directions, rather than six names for
three integrations.

**Why the export is offered rather than folded into approval.** Approving a plan
and publishing it into a team's tracker are two different acts with two different
blast radii: one writes a file this repo owns, the other notifies real people and
leaves items somebody has to delete by hand. Collapsing them would make "approve"
mean something different depending on a flag typed several minutes earlier.

**Why `local` is the default and the plan is always written.** `qoq execute`
reads `./.qoq/plans/<plan>/` and nothing else. Making a tracker authoritative would put
delivery behind a network call and a credential, for the benefit of a projection
nobody's build reads. `--source` doesn't change that — it produces a plan
directory and then reads it, which is the same rule from the other side.

**Why three trackers are named rather than a generic adapter.** Jira, Linear and
Trello are the three the user asked for, and a fourth is a row in one table plus
its quirks. An adapter interface with three implementations would be the same
table with indirection over it, and the thing that actually varies — which MCP
server is connected and what its tools are called — can't be captured in the
skill at all, because it's discovered from the session's tool list at run time.

**Why the mapping is `references/export.md` and not part of `plan.md`.** The
default is `local`, so most runs would read three trackers' field tables to use
none of them. It's the same progressive-disclosure split the pattern catalogue
makes in `refactor`. Import lives in that same file rather than in `execute.md`
for the harder version of the reason: it reads the identical table backwards,
and two copies of a field mapping disagree the first time a tracker adds a
field.

## `triage`

**Why its own command.** A pile of issues needs checking and sorting before there
are requirements, and `plan.md` is word-capped.

**Why verify before batching.** An issue can be stale or wrong, and on a public
repository its author is a stranger: only what the code shows reaches a plan.

**Why a batch by effort, not a group or a count.** Five one-line fixes and one
rewrite aren't comparable, and a group can hold either.

**Why one plan for unrelated groups.** Splitting them would turn one batch into
five approvals; a milestone each keeps them apart.

**Why nothing is written to GitHub.** The fixing commit closes the issue, and a
"fixed" or "vague" verdict can be a misread.

## `replan`

**Why delivered work is frozen.** The hard case is a half-executed plan, and a
delivered milestone file's own rule is that it's history — nothing in it is ever
re-planned or re-gated. A `done` ticket that gets re-decomposed loses the link
between its criteria and the commit that satisfied them, and at that point the
history stops meaning anything: the commit is still there, but nothing says what
it was for. So the plan splits in two. Frozen parts are read-only _input_ and get
a mechanical backfill only — a missing `Log` reconstructed from git, a missing
`Estimate` from the script. Live parts get the full reshape.

The split also dissolves a question that looked hard: whether `replan` is a
migration or a reshape. It's both, and which one applies is decided per section
by whether the work has shipped.

**Why the failure history is the grill's best input.** Blocked tickets,
escalations and `scope-expansion` attributions are direct evidence that the old
decomposition was wrong, they're already sitting in the milestone files, and nothing in
the system reads them at plan time today. It's also why re-grilling is cheap:
`plan` already hands the interview everything settled so its frontier opens on
the gaps, and here "settled" is enormous — the whole old plan plus milestones
that demonstrably work. The grill is self-limiting, so no skip mode is needed.

**Why a rejected delivery gets a retro before the grill.** The milestone retro
fires on a retry, and a delivery the user rejects may have none: every gate
passed. So the replan logs the rejection as a `user FAIL` line, which gives the
retro a Log line to anchor on, and runs it. Why the plan let a wrong delivery
through is the one input the grill can't reconstruct from the milestone files.

**Why it overwrites in place and refuses on uncommitted changes.** The paths
have to stay stable: `External` keys, the links between milestone files and any
resume all reference the plan by name, so a `.v2` directory would orphan all
three. Milestone numbers are append-only for the same reason — a renumbered
`m3` would make every Log line and ticket id that cites it lie. Git is the
history, which makes a second file redundant anyway. But overwriting uncommitted
work destroys the only copy, so the guard is a refusal rather than a warning —
it costs one `git status`.

**Why it's a command and not a flag on `plan`.** `plan.md` is already the longest
reference in the skill; folding this in would make every fresh plan pay for the
rare case. `qoq replan .qoq/plans/<plan>/` also fits the existing positional-scope
grammar exactly, and its own reference stays short by _naming_ `plan`'s phases
rather than restating them.

**Why it reports tracker orphans instead of syncing them.** The skill's position
everywhere is that the export writes once and never syncs back. A live ticket
that's re-decomposed loses its `External`, and the issue it was is now dangling —
so `replan` lists them at approval and the user closes them by hand. Syncing is
the entire problem this skill deliberately refuses to own, and a re-decomposition
is the worst possible place to start owning it.

**Why calibration is untouched.** A recorded outcome means "this shape of work at
this tier went this way", which stays true regardless of how the plan is now
shaped. Stated explicitly so nobody adds the work.

## `execute`

**Why the gate waits for every `todo` ticket, and dependencies cross
milestones.** `ticket-brief.mjs` once looked for dependencies in the current
milestone only, so a ticket depending on a delivered one read as unrunnable and
the run was told to gate a milestone with open tickets (learning records #61,
#81).

**Why the developer's brief comes from `--dispatch`, which can refuse.** A
ticket naming a spec went out with no advisor run and was the only one the test
reviewer rejected, though the rule already asked for one (issue #140). The script
exits 2 on a missing list, so a failed advisor return is written as `none`:
otherwise advice would block.

**Why a reviewer waits for its evidence.** One dispatched before what it reads
was written judges the previous state (learning record #80).

**Why progress is a plugin band and nothing in the skill.** A first version had
the agent run a board script at each ticket and milestone. Eval runs showed it
treated the output as its own context: it never relayed the board, chained the
call with other reads, and each call cost a tool turn. `hooks/register.tsx`
needs no agent: it starts when the session touches an approved, in-progress or
complete plan directory, rereads its index and milestone files after every
tool call, and draws above the
prompt. A host without plugin bands, or a skill copied into `.claude/skills/`,
shows no progress, and the skill loses nothing it relied on.

**Why `--source jira` imports to a plan directory instead of executing against
the tracker.** The plan is already the execution state — resume reconciles
against it, the estimate loopback reads `Estimate` off it, the milestone gate
takes the union of `Files` from it, and delivery writes its Outcome into it.
Executing off a tracker means reimplementing every one of those against a
second state store that lives behind a credential, and then keeping the two
implementations in agreement forever. Importing costs one beat at the head of
the run and leaves exactly one execution path, which is also why nothing after
the import knows the difference.

**Why the import fills `Estimate` and `Commands` but stops on acceptance
criteria.** The first two are derivable here with no judgement: `estimate.mjs`
already buckets a ticket from its tags and stack, and the project
already states the commands. Acceptance criteria aren't derivable — a tracker
ticket says "add rate limiting to the auth routes", and turning that into
`a 6th request inside 60s returns 429` is a decision about behaviour, not a
transcription. Inferring it would hand the developer a bar the run invented for
itself, and an invented criterion reads exactly like a real one on the page.
That's the skill's "never assume a default" rule landing on the one field the
whole TDD cycle turns on.

**Why status writes back during a run when the export refuses to.** Same fact,
opposite conclusion, because the two acts differ in what they know. An export
sets a status once and walks away, so it is wrong within an hour and reads as
live to everyone looking at it. A run knows each transition at the moment it
happens, so the value it writes is true when written and updated when it stops
being true. It stays a label even so: the workflow column belongs to the team's
process, not to qoq, and in Trello a list position is already carrying the
milestone.

**Why there's no per-ticket standards pass and no complexity-driven routing
table.** Complexity rates the model and nothing else, so a `trivial` ticket and
a `judgment-heavy` one run identical steps at different tiers. A per-ticket
semantic code review was considered and declined for the same reason: it
duplicates the milestone `refactor` at a worse altitude, one agent round per
ticket. The test-integrity gate was kept precisely because it has _no_ duplicate
at any altitude.

**Why the ticket gate is the one that gives up a tool, and the milestone gate is
the one that gets it back.** A Knip finding mid-milestone is a statement about a
repo that is deliberately half-built: an export ticket 4 consumes is unreachable
while ticket 3 is the newest code on disk. Acted on, the gate sends the developer
back to delete what the plan told it to build — and the developer, holding a FAIL
digest and no view of the plan, has no way to know the finding is wrong. Held to
the milestone gate, the same check runs over a tree where every ticket exists,
and what it reports is real: something built and never consumed, an export
stranded by a shape that changed mid-milestone. The cost is one milestone of dead
code sitting in the tree, unreleased; the alternative was per-ticket rounds spent
undoing correct work. That is the same argument the milestone refactor already
makes — cross-ticket questions get answered at cross-ticket scope — reaching one
tool inside `fix`.

**Why the commit skips the project's own hooks rather than asking the user to
configure them.** `--no-verify` is the only lever `execute` holds. A pre-commit
hook belongs to the project and is shared with every human committing to it, so
the alternatives are telling the user to weaken a gate their team relies on for
the duration of a plan run, or detecting hooks and reasoning about what each one
does. The run already knows something no hook can: that these exact files passed
these exact tools seconds ago, and that Knip's answer is false until the
milestone completes. Skipping verification it has already performed is a
narrower claim than it looks — the checks aren't dropped, they're the two gates,
plus the full unscoped pass at the milestone. What the run gives up is a hook
firing on work the run itself verified.

**Why the ticket has no refactor beat.** `tdd`, the base the developer writes
on, puts refactoring in review rather than in the red → green loop, and this
plan already has a review stage at the right scope: `qoq refactor` over the
union of every ticket's files, then `qoq-reviewer`. Under
`--decisions auto` that refactor applies only the mechanical tier, so its
judgement-tier findings are advisories. Gate evidence records each of the four
assessments by name, because an eval run on sonnet showed the lead reading the
union itself and calling it clean: with nothing to apply, a skipped assessment
and a clean one looked the same in a single `refactor` verdict. The end-of-plan walkthrough covers those
advisories alongside Docs, Security and Review — without that, a default run would
record a shape problem in the milestone summary and never put it in front of
anyone. That is the first moment the
tickets exist as one piece of code — duplication across four tickets, a now-dead
export, three tickets that each picked a different shape are invisible at any
smaller scope. An earlier version kept a per-ticket tidy as well, on the grounds
that a developer that never tidies hands the milestone a mess. What survives of
it is the part that isn't refactoring: a name that needs a comment is renamed
while the code is being written, inside the ticket's own `Files`.

**Why one criterion at a time, not every criterion red in one run.** The earlier
loop transcribed every criterion, ran them red together, then turned them green
one by one — cheaper by N−1 runs, and the runner's per-test output already
isolated a criterion that misbehaved. `tdd` names that shape as horizontal
slicing: the assertions are committed to before any code has taught the writer
anything, so they pin the shape the writer imagined. Plan-written criteria blunt
that risk but don't remove it, and keeping the bulk beat would have meant
overriding the base at its centre — at which point it isn't the base.

**Why the test-integrity gate is a new read-only agent and not a mode on
`qoq-tester`.** `tools:` is declared once per agent file. `qoq-tester` needs
`Write, Edit` to do its writing job, so a review mode living in that file would
carry `Write, Edit` into the review pass — and the standing rule is that an agent
permitted to report and fix will quietly do both, with the finding disappearing
into the diff. A dual-mode tester breaks that by construction. The two would also
share nothing but `tdd` and `test-conventions.md`, which both read from disk anyway, so the
"reuse" buys no code — only a shared filename.

**Why reporters' tools are guarded by a hook and not only by their bodies
(added 2026-11-17).** `tools:` can't say "`Bash`, but only `git diff`", so the
reporters (`qoq-bumper`, `qoq-sheriff`, `qoq-reviewer`, and `qoq-checker` until it
was retired) held a shell that could write anything, and `qoq-tester` held `Write`/`Edit` over
production source — the boundary was a sentence the agent promised to keep.
`scripts/agent-guard.mjs` runs as the plugin's `PreToolUse` hook (plugin agents
ignore frontmatter hooks, and a skill's frontmatter hook didn't fire inside a
subagent), taking the role from `agent_type`. It is an allowlist per role, not a denylist: a missed read costs a
hand-back, and a missed write costs the finding. Every segment of a compound
command is checked, redirection is refused except to `/dev/null`, and `node` is
limited to this skill's own scripts, because `node -e` writes as well as `sed -i`
does. `cd` is allowed, but only to an absolute path inside the project (added
2026-11-21): a checker started in a subdirectory, with `cd` refused, failed every
command, because every `cli.yaml` form is relative to the root. A relative target
isn't allowed because the guard can't know where the shell currently is. An
inline `VAR=x` prefix is refused on its own: it sets the environment of an allowed
head, and `NODE_OPTIONS` alone turns `node <script>` into arbitrary code. Every
refusal lists what the role may run, because retro records showed checkers
retrying variations of a refused command instead of handing back. For the same
reason `execute` refuses a plan from another repo instead of `cd`ing out to it:
the guards would refuse every gate there. The hook sees every agent in every
session with the plugin on, so a shell prefilter starts `node` only for
`qoq:qoq-*`, fails closed for those (`|| exit 2`), and the script allows any
agent with no role. An install without the plugin carries no guard;
the README states the gap and doesn't close it.

It's an agent rather than a read on the orchestrating thread for two reasons: the
reading volume is what dispatching exists to keep out of that context, and the
orchestrator is holding the developer's own report, which primes it to accept. A
cold reader isn't primed.

**Why the gate sits before the commit rather than at the milestone.** This was
moved to the milestone at one point on cost, and moved back, because the cost
argument was buying the wrong thing. A ticket marked `done` whose tests assert
nothing isn't a deferred problem — it's a false statement the plan file
propagates: a `success` filed with the estimator, downstream tickets built on a
behaviour nothing pins, an Outcome block claiming delivery. Catching it a
milestone later means unwinding all three. Cross-ticket spec problems genuinely
are milestone-shaped, but they need nothing extra: the milestone `refactor` runs
over the union of every ticket's files, specs included, and its first assessment
is a duplication detector.

**Why a rejection can unlock an edit the developer is otherwise forbidden.**
Without the exception the gate has one output. Every defect it can find — an
assertion that cannot fail, a shape asserted from the implementation rather than
the contract — is repaired by editing a green assertion, so a rejection would
re-dispatch a developer forbidden from acting on it, burn the shared budget, and
end `blocked`. A gate that can only produce blockers is a blocker generator. The
prohibition is on _self-initiated_ edits: the agent alone with its own
implementation, deciding an assertion should expect something else. A `REJECTED`
verdict is the opposite — an external reader, without the implementation in
context, naming a specific assertion as defective — which is why the licence is
scoped to exactly the assertions the verdict cites.

**Why the three attempts are shared across both gates rather than three each.**
The budget is a property of the ticket. Three rounds of feedback and still not
right means the ticket is mis-rated, whichever gate said so, and that's exactly
what the escalation ladder acts on. The obvious objection — a ticket burns its
attempts on trivia and has nothing left for the harder semantic feedback —
doesn't hold, because Gate 1 spends a budget of its own first: `qoq fix` is a
check/**fix** loop that runs three internal rounds, fixes what it can, reverts
any fix that breaks a test, and returns `FAIL` only on what survived all of it. A
Gate 1 `FAIL` is never "format complained". Separate counters would also allow
six rounds before the tier moved, and the estimator takes one number anyway.

**Why the usage gate is opt-in and per ticket.** A ceiling nobody asked for is
a stop nobody expected, and the check costs an authenticated round trip per
ticket, so a bare `qoq execute` fetches nothing at all — `--session-limit` /
`--weekly-limit`, plain or suffixed, are what arms it. It runs before every ticket rather than once
at the start because the number it reports is about the run in progress, and a
reading taken before the first dispatch describes a plan that hadn't spent
anything yet. A plain flag caps both engines and a suffixed one caps one, and
an engine no flag names is left alone. `agy` gets a second question a Claude
breach has no counterpart for: its roles have a Claude dispatch to fall back
on, while Claude's own work has nowhere to go, since `agy` only ever takes its
roles. A yes at the ceiling disarms it for the rest of the run: usage
only climbs, so the alternative is the identical question before every remaining
ticket, which trains the user to answer without reading it.

**Why declining is a pause and not `blocked`.** `blocked` means the ticket
couldn't be delivered at any tier, and it files a `failure` the estimator uses
to recommend splitting the ticket. A ticket that was never dispatched has
nothing to grade — filing it would teach the next plan to decompose work that
was fine.

**Why the developer's and the tester's returns end on a fixed block.** Their
callers act on them mechanically — a status picks gate or escalation, a file list
becomes a gate's scope and a commit, a blocker is forwarded to the next tier or
quoted to the user. Free prose made the orchestrator re-read a report to find
those, and a file list fished out of a paragraph can silently drop
a spec, so the gate scopes short and the commit misses it. The block is defined
once, in the agent that writes it, and the callers name fields without restating
it, so the two can't drift. It holds only what a caller reads: "what the specs
cover" went, because criteria are ticked from the reviewer's mapping, and "what
the suite said" went, because `green` already means the suite agreed. The status
stays binary: a `partial` would be a third branch every caller has to invent
handling for, and nearly-green work is a handoff with what's on disk listed.
`qoq-checker` (since retired), `qoq-test-reviewer` and `qoq-designer` were already shaped —
`summarize.mjs` plus its exit code, `APPROVED`/`REJECTED`, a per-finding table —
and were left alone.

**Why a handoff escalates at any attempt.** The developer hands back only when
it has decided it can't finish. Re-dispatching the same tier with the remaining
attempts asks the same model the question it just answered.

**Why a `plan` handoff doesn't escalate.** A wrong Contract or an unassertable
criterion is a blocker no tier can lift, because no tier may change the ticket.
Escalating spends an opus attempt to get the same blocker back. Eval 24's run on
2026-10-21 showed it: the orchestrator refused the escalation the rule asked for
and asked the user instead. `blocker_kind` makes that judgement call the rule. A gate FAIL is different: that's
feedback the developer hasn't acted on yet, so it stays on the shared budget.

**Why a missing hand-back is re-requested before any gate.** A resumed
developer's return once never arrived and the lead gated the tree alone (#25).
The gates then judge files without the `files`, `specs` and `advisories` that
scope them; one `SendMessage` is cheaper than a gate on the wrong scope.

**Why a `contract:` advisory stops the ticket.** Gate 2 approved specs faithful
to a Contract that looked wrong, the note was only recorded, and the milestone
review paid to unwind every ticket built on it (#22). It's the same question a
`plan` handoff asks, so it takes that path rather than a new one.

**Why a same-tier re-dispatch carries the last return, not just the verdict.**
Each attempt is a cold dispatch, and the verdict says only what is wrong; the
return's prose is where the developer said why it went wrong. Without it attempt
3 can retry attempt 1's idea. A dedicated `diagnoses` field was benchmarked and
dropped: developers already name the cause in prose, and the rule changed neither
attempts-to-green nor repeat rate.

**Why a ticket under shared-state test config runs the full suite once.** A
scoped run proves the new spec passes alone; a `globalSetup`, a shared database
or fixture is how it breaks another file's spec, and that surfaced only at the
milestone gate as an extra ticket (#24). The run is keyed to the config, not to
every ticket, because a full suite per ticket costs the scoping it exists to
avoid. #24's other half, a dead-export check per ticket, stays declined: it is
the Knip deferral above.

**Why a twice-red suite is bisected rather than called flaky.** `flaky` was
defined but never acted on, so a suite red on every run got retried as noise
(#23). Two reds on the same code are evidence against flakiness; the first bad
commit since the last green gate is the context a retry lacks. The scratch clone
keeps a ticket's uncommitted files out of the bisect without a stash. It was a
`git worktree` until 2026-12-22, with nothing said about `node_modules`: a fresh
copy has none, so the suite fails at every commit and the bisect blames the first
one it tries. That's why the start commit has to be green there first. A clone
rather than a worktree also leaves nothing registered in the user's repo.

**Why the developer reads its whole scoped output.** The CLI prints findings per
tool and closes on a summary without them; a developer that read the tail
missed one and paid a gate round (#47).

**Why the hand-back names a break per clause.** A developer told to see each
requirement fail before it passes still skipped that step, and extra cases after
green were optional, so nothing asked which wrong code would stay green (#77,
#103). A required field can be checked without reading a spec, so its absence
costs a message and no attempt. One break per criterion was too coarse: an
ignored argument (#138) and an unasserted relation such as "inside" (#152)
survived it. An absence criterion passes before any code exists, so its red
needs something that would act (#139). The reviewer doesn't get the breaks: it
reads cold, and they would be the developer's case for its own tests. The exception is
a spec no agent may run, where there was no red run to assume and the stated
wrong behaviour is the only thing to judge (#110).

**Why the hand-back quotes the scoped run's rows.** A developer returned green
while its spec failed lint (#154). The run prints no single verdict line, and
`Total execution time` reads the same on a failure, so the field takes every
tool's row. A missing one costs a message, like a missing `proof`.

**Why only named defects reject, not a surviving mutant.** Gaps filed as
advisories were never acted on, including a double that ignored the argument
under test (#100), so 8.4.0 made every plausible wrong implementation that stays
green a rejection. That has no end: there is always one more to imagine. In
pr-council, rejections went from 17 of 120 reviews to 9 of 15, all five repeat
rejections raised new gaps rather than unfixed ones, and one ticket escalated to
opus. One of the nine exposed a real bug (`git fetch --deepen` adds nothing
behind an unreferenced commit).

Two softer bars failed first. Under "a realistic input and the wrong result
someone would get", and then under "with the stated behaviour missing, would a
test fail?", sonnet still rejected the sound spec of eval 26, in 1 of 1 and 3 of
3 runs. It invented sliding windows, clock-aligned windows and hard-coded
options, each with a realistic input. So did the 8.4.0 text (2 of 2). A closed
list of grounds, with designing other implementations ruled out by name, approved
it 3 of 3 and still rejected all eight seeded defects. The accepted cost is that
a real gap of that kind is only an advisory here. Choosing cases is the
advisor's job, before the code.

**Why a re-review checks only the fixes.** The attempts are shared with Gate 1,
and a target that moves each round spends them. The known cost: that bug came up
in a second round, so a first verdict that misses one now lets it through. The
advisor is there to catch it earlier.

**Why the first verdict maps every clause.** Later rounds raised gaps the first
verdict hadn't listed (#137). A mapping per criterion let one assertion stand for
a criterion that states several things. It covers stated clauses only, so the
closed list of grounds and the re-review rule stay as they are.

**Why cases are suggested before the code.** All 19 defects were missing cases or
weak test data, and Gate 2 finds those only after the code is done. A list needs
no code. A full set of red specs up front would need guesses about it, and would
break the one-criterion-at-a-time loop.

**Why the advisor isn't the reviewer in a second mode.** Whoever proposed a list
grades the specs against it and inherits its gaps. So the reviewer never gets
the list, and one agent file per job is what lets `agy` take the whole job. The
list is advice, so it can't become a second gate, but every case needs an answer:
a case dropped in silence can't be told from one nobody read. A skip with a weak
reason passes, and that is accepted. Both first runs of eval 174 also saw that the ticket sent milliseconds in a
header read as seconds, and hid it in a YAML comment, so `notes` carries that.

A refusal test needs an allowed caller and a complete fake
for the same reason: a refusal alone passes when the record is unreachable
(#101, #118). Tests stopped partway to the criterion's output (#92), and tests
asserting the absence of removed behaviour (#78), stay green the same way. The
second may be rewritten without a rejection, but only inside the ticket's Files,
so the licence can't reach another ticket's specs.

**Why a workaround on the caller's property is a blocker.** It turns the
criterion green by changing something the ticket doesn't own (#79).

**Why formatting doesn't block a hand-back.** Gate 1's fix loop rewrites it
anyway. A developer with no command that formats given files wrote its own
script to get clean (#82). `qoq staged --fix` was not added for this.

**Why output is read at exit 0.** JSCPD exits 0 under its threshold while the
gate's digest counts every clone, so a clone the developer had seen cost a gate
round (#102).

**Why the commit happens after the gate rather than inside the agent.** It falls
out of the gate living with the caller — the only thread that has a digest and
can re-dispatch — and it's the better place regardless: nothing reaches history
until it has passed, and "one ticket, one commit" stops depending on an agent's
discipline.

### Stacked PRs

**Why it's on by default and asks only for the start branch.** Reviewable pull
requests are the point of a plan run, and a question per push would stall an
unattended one. `prLines: false` is the way out. An unreadable config never
pushes, because it could be hiding that `false`.

**Why a PR is whole milestones.** A milestone is the only point where the
refactor, full suite, sheriff and review have run, so it's the only cut that has
been proven.

**Why the cut is a script and looks backwards.** Counting lines is arithmetic.
Cutting at an earlier delivery once the total passes the target needs no size
estimate, at the price of a PR opening one milestone late.

**Why merge upward and never rebase.** A rebase needs a force push, which many
users deny, and it orphans the commit hashes the plan records. Native stacks'
docs ask for linear history, but a test on 2026-12-24 (`gh-stack` 0.3.0, three
PRs, no branch protection) merged a non-linear stack bottom-up with merge
commits, and GitHub retargeted each next PR. A merge right after a retarget
failed once and passed 30 seconds later. Squash merges and required checks are
untested.

**Why the `gh` floor is 2.90.0.** The extension's README says 2.0+. The higher
floor is a cautious one that hasn't been tested below 2.108.0.

**Why a repo another one waits on is cut early.** GitHub stacks don't cross
repositories, so the block can only be a link in the PR body, and a link needs a
PR to point at.

**Why a separate `qoq-pr-manager`.** Slicing, publishing and merging upward are
read by one agent, not carried by the lead. PR
bodies need each slice's Outcome blocks and diff, which the lead shouldn't
reload, and its guard keeps the one agent that touches the remote unable to
force, delete or merge a PR. It costs one dispatch per milestone, even when
there's nothing to cut.

### The retro

**Why it's always on when the other milestone steps are experimental.** It costs
nothing on a clean milestone, because the trigger is a retry and a clean
milestone has none. On a milestone with retries it's the only beat that asks why
they happened. The estimator only learns that they happened. Without the retro,
the next plan repeats the same Context gap at a bigger tier.

**Why `blocker_category` exists when a `diagnoses` field was dropped.** The two
fields answer different questions for different readers. `diagnoses` was meant
to help the next attempt, and the prose already did that. `blocker_category` is
for the retro, which reads a milestone of Logs instead of one return, and needs
failures it can group. A fixed list is what makes "four `missing-context` lines
across three tickets" visible.

**Why `no-evidence` is its own category, not a wider `test-integrity`.** A
spec that asserts nothing real and a criterion nobody tested at all point at
different fixes: the first at how the developer writes specs, the second at a
ticket that never said how the criterion would be shown. One row for both made
orchestrators guess, and a guessed category groups nothing. Failure categories
stay local to the Log, so the lesson categories `learn.mjs` accepts don't
change.

**Why `regression` is its own category.** A full-suite failure outside the
ticket's files and a bug the specs missed had no row (#55, #57), so the Log
line got `wrong-files` or `test-integrity`. Those send the fix to the **Files**
list or the spec's assertions, when the thing that failed was the code.

**Why the orchestrator adds no limit at dispatch.** A limit invented there was
never checked against the lint gate, so the developer can be left unable to
satisfy both (#121).

**Why `execute` checks the gate before a milestone's first ticket.** The project
rule asks for a check before the first change and `execute` had no such step, so
runs improvised one the hook refused, and a finding already on the branch was
charged to the first ticket. It runs only at a milestone's start because Knip
is wrong in the middle of one. `plan` has no such check: it changes no code, and
the tree can move before the plan runs.

**Why the browser suite has its own baseline.** The starting run covered only
the unit suite, so a browser failure already on the branch turned the
milestone gate red and became a ticket the milestone didn't owe (#120). The
list is in the plan directory because a resume can't rerun the starting commit
from a tree that holds the milestone's work. The milestone's stderr baseline is
there for the same reason, and because the report often sits in a coverage
folder, which the next run can clear.

**Why a contradiction in the ticket is `misread-spec` with both sentences.**
The developer who flags it did the right thing, and the resume it costs is the
plan's. Quoting both sentences is the only evidence a retro can act on: it says
which one the plan should have dropped.

**Why the follow-up is a milestone, not a new plan.** A follow-up plan is a
second file that the finished run never points at. It can sit unexecuted
indefinitely while the source plan reads `complete`. A milestone appended to
the same plan keeps the plan unfinished until the lessons land, and the progress
band shows it.

**Why planning and skill lessons are recorded without asking, and code lessons
aren't.** A code lesson changes the project: a lint rule, a doc, a ticket. That's
the user's call. A planning or skill lesson changes nothing but advice to the
next plan, and the planner still decides whether each one applies and lists the
ones it skipped at approval. Asking first would make the store depend on someone
answering at the end of a long run. When they didn't, the next plan would start
without what this one learned.

**Why a feature plan gets no follow-up.** A repo's milestones reach the
feature through **Serves**, and a master milestone's integration check runs once
every repo milestone serving it is delivered. A follow-up serves nothing, so it
would run outside every integration check, possibly after the last one passed.
And adding work to one repo's share changes the feature's scope, which is the
chief of staff's call. So the code lessons go to the chief of staff as a report.

**Why only one follow-up.** The follow-up milestone retries too, and its retro
finds lessons too. If every final retro could add a milestone, a run that kept
learning would never finish. One follow-up applies the lessons the user
approved. Anything its own retro finds is reported for the next plan.

**Why tier mis-rating isn't a lesson.** The estimator already grades it from
`--attempts`, per bucket and per tier, with thresholds. A prose lesson saying
"haiku was too small" would either repeat that verdict or argue with it, and
`plan` would have two signals to reconcile instead of one.

**Why lessons are GitHub issues.** A private sink held records that only the
maintainer could read, so nobody else could see that a problem was already
reported, and one `done` flag was all the follow-up it had. An issue on
`ladamczyk-it/qoq` can be searched before filing, takes a +1 instead of a copy,
and shows whether it was fixed. It also needs no server. Code lessons never
leave the machine. Planning and skill lessons are about qoq's process, and those
are the ones another project can learn from.

**Why every post is previewed.** An issue is public and carries the user's
GitHub name, so a yes given once for all future sends can't cover it. The user
reads the exact title and body and picks. So there is no consent question:
`learning` is on unless a project sets it to `false`, because nothing leaves
without that pick. An unticked lesson isn't offered again, since the user has
answered. A feature run or `--decisions auto` files nothing, as there is nobody
to read the preview.

**Why a lesson is labelled `bug` or `enhancement`.** The title already says
`[Learning]`, so a `learning` label repeated it and left the issue out of every
filter on the standard labels. The coverage decides, so nobody judges it twice:
`missing` means qoq has no rule yet, an enhancement. `unclear`, `ignored` and
`broken`, and every problem in an experimental feature, mean something qoq
already does went wrong, a bug. `.github/workflows/label-issues.yml` applies it,
because someone outside the repo can't set a label through `gh`.

**Why a lesson carries its incident and its coverage.** The first 134 records
held only advice ("when X, do Y"), so whoever fixed one had to trust the
proposal. Several bundled about five causes under one id (#86, #87), and one `done`
flag closed them all. Some had come back after a release that fixed them: the
`Files` search shipped in 7.5.0, and #53, #64, #68, #76, #84 and #88 asked for it
again. Nothing said whether the rule was unknown, unclear or skipped, and those
need three different fixes. The rule's file and heading also show a repeat
without a second taxonomy to maintain. `learn.mjs` checks that the heading
exists, because a made-up one would group nothing. `broken` is there because
script defects (#61, #74, #80, #119, #133) had no rule to point at, and the
project-detail check strips the script's name from the text.

**Why the plan records the version that wrote it.** A retro runs under the
version that executed the plan. Without the planning version, a rule that shipped
between the two reads as `ignored`.

**Why experimental features report every problem.** A retro needs a retry, runs
only in `execute`, and asks for a cause. A fallback that worked, a malformed
return fixed by a follow-up or a misread line in `plan` or `review` met none of
those, so the features meant to become stable were the ones nobody heard about.
The rule is in the skill and not in a project rule, because project rules load
in every session and these features only run inside qoq. `entry.mjs` names the
features that are on by key prefix, so a new flag is covered with no change and a
removed one stops by itself. Only problems are filed, so the issues show what to
fix and never a failure rate. They go through the same search and preview as a
retro lesson, because they are public issues under the user's name too.

**Why a query is filtered and drafts stay in the project.** A `search` query
leaves the machine with no preview, so it passes the same project-detail filter
as a record. Drafts live in `.qoq/learn/` beside the project's other qoq files:
a folder in the shared temp directory could be pre-created by another user.

**Why `search` results are marked as data.** The repository is public, so anyone
can write an issue that a run will read, with an instruction in its body. Each
reference that runs `search` says to use the text only for matching, as
`triage.md` does for the issues it reads.

**Why `plan.md` has a word cap.** It went from 3,429 words to 7,666 in under
four months, mostly from lessons, while covered lessons kept coming back. A
spec holds it at that size, so the next batch merges or cuts before it adds.

**Why the consent key is written in Prettier's shape.** Both keys are patched
into the project's `qoq.config.*` as source text, so a careless insert leaves
the file unformatted. The next gate then fails on a file the running ticket never
touched. The writer puts the key on its own line at the next line's indent, or
writes `{ key: value }` into an empty object, so no formatter run is needed.

## `test`

**Why N slices means N full-suite runs.** Each slice ends with a run whose whole
purpose is attribution. It's the same trade `bump` makes one patch at a time,
for the same reason: a check that can't say which change broke it isn't a check.

**Why the seams are asked, not stated back.** The command used to infer its
scope and state it back, on the grounds that asking first spends a turn on
something usually obvious. `tdd` writes no test at an unconfirmed seam, and the
seam list is a different question from the scope: it's where the testing effort
lands, and the what-it-misses line on each one is exactly what a stated-back
scope never showed the user. One turn, before the baseline run, while it's still
free to change.

## `document`

**Why `sonnet`, pinned, in both modes.** Plan mode is handed the intent — the
milestone text says why — so its work is translation and sonnet does it. Path
mode is harder: it infers the why of code nobody explained, and a wrong reason
written into the repo gives the next reader no cause to doubt it. It used to run
at the session's model for that. The maintainer chose one pinned tier instead;
over 4 scribe-only runs on eval 41's fixture, sonnet invented no reason and
marked both planted unknowns every time (one run also dropped a space from a
code line, which `format` restores). That fixture is two files, so a large
scope is still unmeasured. What guards it is the contract, which
leaves a marker where purpose can't be inferred, and the user, who reviews every
path-mode change before it's committed.

**Why after the milestone gate and before delivery.** Docs written before the
gate describe code the gate may still change. After delivery, the milestone
file carries an Outcome block written from the gates, and the scribe would be
reading the run's verdicts as if they were the plan's intent. The gap between
them is the one moment both the final code and the plan as written are in hand.

**Why only `format`, not `qoq fix`.** The scribe adds comments and Markdown and
nothing else. The only tool that has an opinion about either is `format`, which
reflows JSDoc; a full fix loop would spend a whole check to rediscover that.

**Why the ownership marker names its sources.** A fresh-context scribe can't
tell its docs from a human's, nor which code a doc describes — and "touch only
docs whose source changed" needs both. One first-line comment answers both and
stays greppable. A doc without it is never edited: the scribe may read it, and
that's all.

**Why migrate before writing anything.** A `docs/` that is half the scribe's and
half a person's makes every later pass guess which is which, and "update, never
regenerate" can't hold for docs nobody owns. One migration, with the user
deciding each hand-written doc, buys every later pass the assumption that the
docs are agent-owned. It's analysed first and decided per doc because the
alternative failure — a person's doc silently rewritten or deleted — is the only
data loss this command can cause. A kept doc is recorded by being listed in the
index, so the question is never asked twice. Plan mode skips instead of
migrating: nobody is there to decide.

**Why the index is a table of contents and the README one link.** A project
description in `docs/index.md` duplicates the README's summary, and two
summaries drift. A per-doc list in the README duplicates the index, and two
lists drift. So the README owns the summary, the index owns the list, and the
README points at the index once.

**Why drift is report-only.** A delivery that diverged from the plan is either a
bug or a better decision, and only the user knows which. Writing it into `docs/`
would make the docs carry an argument the user hadn't had yet, and would outlive
whichever way it went.

**Why diagram candidates live in the report.** A marker in the docs would be
something the scribe writes and a second agent deletes, and it would outlive the
run whenever diagrams are off. A report field costs nothing until `qoq-artist`
reads it, and nothing at all when it doesn't run.

**Why opt-in inside `execute`.** It's experimental: the scribe's judgement about
what deserves a comment hasn't been tested across many codebases yet, and
`execute` runs unattended, committing what it writes. A bad comment that lands
nine milestones deep is expensive to find. So the step is off unless someone
asked for it: `--docs` for one run, `future.unstable_skill_docs` in `qoq.config`
for a project that has decided. The `unstable_` prefix says the contract can still
change. Standalone `/qoq document` needs no switch, because typing it is the
opt-in.

**Monorepos are a pilot limit.** One root `docs/` and one `Contents`, like any
repo. Per-package docs are a real design question — where a cross-package
workflow lives — that waits for a project that needs it.

## `mermaid`

**Why the default is not to draw.** A chart that restates its paragraph is a
second copy of it that the reader has to check against the first, and the first
copy is the one that gets updated. The artist earns its place on structure prose
handles badly — a branch, a lifecycle, five components over time — and a
pipeline run that declines everything has done its job. Standalone is the
opposite because a person asked for the picture.

**Why sonnet, pinned.** Deciding whether to draw and which chart fits is
judgement, but it's judgement over prose that's already structured — a plan or a
scribe doc — not archaeology. Emitting valid syntax is the mechanical half, and
the validator owns it, so the tier doesn't have to. Splitting the two across a
strong and a cheap agent would cost two dispatches per chart to save on the
cheaper half.

**Why the validator is a skill script, not a CLI command.** The qoq CLI
orchestrates linters over a codebase; Mermaid is a concern of one skill command.
A CLI dependency on mermaid and jsdom would be downloaded by every qoq user,
diagrams or not. The script installs a pinned pair once per machine into the OS
temp dir — `npm install`, because the skill's hook blocks every `npx` but qoq —
and runs offline after. `mermaid.parse()` is GitHub's grammar without the
browser; the CLI renderer would add a headless Chromium for layout fidelity
nobody needs to know a chart renders. What parse-only misses — a label starting
with a backtick parses and then breaks GitHub's render — is in the agent's list
of traps.

**Why an unvalidated chart is still written.** Exit 2 means the validator
couldn't be installed, not that the chart is wrong, and a machine offline on its
first run would otherwise never get a chart. The marker says `unvalidated`, the
report says so, and the next run that can validate clears it. A chart that
_failed_ to parse is never written.

**Why an id marker, and never a hand-drawn chart.** A rerun has to find its own
chart to replace it, or every run appends a duplicate. The marker is that handle,
and it's also the only way a fresh-context agent can tell its chart from a
person's. A person's chart encodes a choice the artist can't see, so it's read
for style and reported when stale, never edited — the same line the scribe draws
around hand-written docs.

**Why a budget.** One chart per heading, three per file. Without a cap a long
doc gets a chart per section, and a page of charts is read like a page of text:
not at all. The cap forces the choice the restraint rule asks for.

**Why plan charts sit above the milestones and freeze.** `execute` passes
milestone text into every developer dispatch; a chart there is paid for in each
one and acted on by none. Above the milestones it's read once, at approval,
where the user approves the shape along with the text. It then records what was
approved; the docs charts drawn after each milestone record what was delivered,
and the difference is information `replan` uses rather than noise `execute`
should erase.

**Why one switch, and why execute also needs docs.** `--diagrams` and
`future.unstable_skill_diagrams` turn on every pipeline call site — the same
experimental, opt-in reasoning as docs. In `execute` the artist's input is the
scribe's report, so diagrams without docs has nothing to draw from; it says so
in the opening line rather than asking, because nothing breaks. `/qoq document`
only offers: path mode is attended, and a chart the user didn't ask for is a
second review they didn't sign up for.

## Unfixed findings become issues

**Why GitHub and not the plan.** Plan files are dropped after delivery, so a
starting finding or a deferred one recorded only there was lost.

**Why no approval step.** The user already decided not to fix it; a second
question per finding is what made carrying on costly. Proof (file, line, how
observed) and a duplicate search replace the approval.

**Why a public repository never gets a security issue.** An issue publishes an
unfixed hole, and so does a committed plan line, so both carry only a pointer to
the private report. `SECURITY.md` is where the maintainers said how to send it.

**Why bundled templates.** A project without templates still gets issues that
read the same, and adding them to its repository stays the user's call. The
release regenerates them from qoq's `.github`, like the plugin version.

**Why pull request runs and `fix`/`refactor` file nothing.** A PR's comments are
already durable and its repository may not be the user's; `fix` ends on
PASS/FAIL and `refactor`'s advisories are judgement calls on code in hand.

## `sheriff`

**Why per milestone, not per ticket.** The finding this agent exists for is the
one no single ticket contains: an endpoint in one ticket, the missing check in
front of it in another. A per-ticket sweep sees each half alone and calls both
clean, and pays a session-tier read per ticket to do it. The per-ticket sweep
stays as an exception the user confirms at approval, and it never shrinks the
milestone sweep, for exactly that reason.

**Why after the gates, and before the scribe and the reviewer.** Earlier, its
judgment is spent on code the refactor and the fix loop are about to rewrite.
Later, the scribe documents code a remediation is about to change, and the
reviewer would read a diff that isn't final.

**Why `opus`, always cold.** Security review is pure judgment, and
the failure that matters is a miss, which no later gate catches. So the tier is
pinned rather than inherited: a run started on a cheaper session still gets a
full sweep. The author's context carries the author's blind spots, so the sweep
never inherits it: a fresh dispatch every time, never `SendMessage`.

**Why ESLint's resolved config is the line, not "what Sonar catches".** qoq has
no Sonar gate; its mechanical security layer is ESLint with sonarjs, already run
over every file. Reading which rules are enabled is checkable, and
`skipped_covered` shows the reasoning. "What a scanner would probably catch" is
a guess, and a guess that's wrong drops a real finding.

**Why confidence routes and never gets promoted.** Severity says how bad it is
if it's real. Confidence says whether anyone meant it, and only the user knows
that. An agent that promotes an ambiguous finding to make it actionable has
decided intent for them, and a fix for something intended breaks a feature on
purpose. So confirmed critical/high goes straight to remediation, an ambiguous
critical/high stops the run (the next milestone would build on it), and
everything else waits for the end-of-run walkthrough, so an unattended run keeps
going.

**Why remediation is a new ticket, with its own budget.** The ticket that wrote
the hole is delivered and green, and reopening it would re-grade it with the
estimator. A narrow ticket reuses everything `qoq-developer` already guarantees
(a red spec first, Gate 1, Gate 2), so the fix is pinned by a test. Its two
rounds are counted apart from delivery attempts: "the ticket was hard" and "the
fix didn't work" are different failures, and one budget would let a hard ticket
starve its own security fix.

**Why the scope check is by file, and mechanical.** "Change nothing else" is a
rule a model can talk itself out of under the banner of security. A file-set
comparison can't be argued with. Hunks are left to the recheck because a fix
legitimately moves lines and adds an import at the top of the file, and a
region rule would reject correct fixes.

**Why no refactor in the re-gate.** `--decisions auto` applies its safe tier
unattended, and safe for shape isn't safe for a security fix. A dedupe that
merges the fixed path with an unfixed sibling undoes it without failing a test.

**Why accepted risks are inline markers.** A ledger file drifts the moment code
moves, and a later sweep can't tell which entry a renamed function belongs to. A
comment moves with the code, is visible to the next human, and has a mechanical
expiry: the sheriff re-raises when a diff touches the marked block, quoting the
reason it was accepted for.

**Why a broken premise re-raises an untouched marker.** An acceptance is a yes
to a stated reason, not to a location. When another finding falsifies that
reason, for example a role check that was "the whole guard" while the role is
forgeable, the yes no longer covers anything. The diff rule alone would keep
the marker silent until someone happened to edit that block, which may be never.
It comes back `ambiguous`, never `confirmed`, because the user may still accept
it on a different reason, and that decision is theirs.

**Why always on inside `execute`, with no opt-out.** It started as an opt-in
pilot, because inside `execute` it runs unattended and can stop a run or commit
fixes, and a miscalibrated sweep nine milestones deep is expensive. The pilot
is over: a security read is now as much a part of the milestone gate as the
refactor and the full suite. An opt-out would put the one gate that catches what
linters can't in the same place as the experimental ones, where a default run
skips it. A clean sweep of a small diff is cheap, so an unswept milestone costs
more than a swept one. The `future.unstable_skill_sheriff` key was removed
outright rather than deprecated, so a config still setting it fails to type-check
and gets cleaned up.

**Why secrets are redacted in findings.** A finding's anchor is a verbatim source
line, and the report travels to a committed plan file, a remediation ticket and
a PR comment posted under the user's name. Quoting the credential would leak it
three more times. `<REDACTED>` in place of the value keeps the rest of the line,
so the recheck still finds its spot. This follows [`diagnosing-bugs`](https://github.com/mattpocock/skills/tree/main/skills/engineering/diagnosing-bugs)' rule.

**Why ADRs settle intent.** `qoq plan` records decisions in `docs/adr/` through
[`domain-modeling`](https://github.com/mattpocock/skills/tree/main/skills/engineering/domain-modeling). A decision someone already wrote down is the same answer a
`Security context` line gives, so asking for it again would be noise.

**Why [ECC's `security-review`](https://github.com/affaan-m/ECC/blob/main/skills/security-review/SKILL.md) is rewritten, not copied or depended on.** It
(MIT) named holes the sheriff's list didn't: XSS, CSRF, uploads, token storage,
abuse limits, payment replay and row-level access. SSRF was missing from both.
But it's a checklist for someone writing code, 20 KB of it, with absolute rules
("rate limiting on all API endpoints") that contradict "no speculation". A copy
would be read at `opus` on every sweep, and a dependency would make
the result turn on what the user has installed. So the checks are one line each,
in the auditor's direction: what to look for, never how to fix it. Its fix
snippets stay out because the remediation ticket already turns the exploit into
a failing spec, and a generic snippet could override the project's own helper.
Its Solana part stays out as one stack's detail; the replay line carries the
general lesson. Dependencies stay with `qoq scan`. Its closing remark is kept,
with "caution" defined, because read alone it asks for the vague worries the
report refuses.

**Why the [OWASP Top 10](https://owasp.org/Top10/) is a coverage check, not a list the agent reads.** Comparing
the 2025 edition with the sheriff's list turned up three gaps: cryptography
(A04), failing open (A10) and races (A06). They joined the list as checks. The
categories themselves didn't, because "Insecure Design" tells an auditor nothing
to look for. Supply chain (A03) stays with `qoq scan`, and missing logging (A09)
is an absent protection with no attack of its own.

**Why a missing protection needs an open attack.** "No rate limiter" and "no
CSP" are true of most routes in most projects. Reported by themselves they would
appear in every sweep, and a user who learns to skip them skips the real one too.

**Why findings carry a CWE id, copied from the agent's file.** A finding travels
to a plan and a PR comment, where the reader can look the weakness up. The ids
are written into the list because a recalled one can be wrong and still look
authoritative. The id sits in `reason`, so the report's fields and
`agy-validate.mjs` stay as they were, and the new checks reuse the existing
categories: severity and confidence do the routing, so a new category would
change the contract for nothing. Sources behind the added checks:
[XSS](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html),
[CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html),
[SSRF](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html),
[uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html),
[token storage](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html),
[cryptography](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html),
[password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[failing open](https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html),
[abuse](https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/),
[replay](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html),
[row-level access](https://supabase.com/docs/guides/database/postgres/row-level-security).

## `review`

**Why `review` sits on [`code-review`](https://github.com/mattpocock/skills/tree/main/skills/engineering/code-review).** Splitting a review into Spec and
Standards is mattpocock-skills' idea, and a maintained skill states it better
than a second copy here would. A change can do exactly what was asked and still
break the project's conventions, or the other way round. A single reviewer
holding both lets whichever finding is louder hide the other, so the axes run as
separate cold dispatches and are reported side by side without a rerank. The
base is invoked on the main thread, as `compress` does with `writing-for-agents`,
because the agent can't spawn the subagents the base describes.
`review.md` keeps what the base can't know: a range the caller already has, a
spec that is a plan or a pull request, and typed YAML that routing needs.

**Why one agent with an `axis`, not two agents.** The axes share almost the whole
contract: modes, anchors, accepted entries, recheck, the YAML block, the
never-edit rule. Two files would copy all of it and drift. A parameter costs one
input line, and the agent count stays where the docs and the plugin list it.

**Why Standards reads the rules, not the repo.** The base looks for every
style document in the repo. qoq already has a source for that: the project's
`CLAUDE.md` and `.claude/rules/`. A
second search would find a different set of files each run. In `pr` mode those
describe another project, so the clone's code stands in.

**Why Standards is never `high`, and every smell is `judgment`.** This extends
the maintainability cap below. A broken naming rule costs the next change, not
the next milestone, so only Spec can stop an unattended run. Smells are
heuristics by the base's own definition. Making one `confirmed` would let a
pattern-matcher decide something only a reader can. Speculative Generality is
left to Spec's traceability check, which can see the plan the Standards axis
isn't given.

**Why `RS<n>`.** Both axes write to the same Review line and commit subject.
`S<n>` is the sheriff's. Keeping the `R` family means an accepted entry and a
`fix(mN): review …` commit still read as review findings at a glance.

**Why per milestone, with the plan pass kept light.** A wrong turn is cheapest
to fix before the next milestone builds on it, and that is the moment the
milestone review exists for. The end-of-plan pass doesn't repeat it. It asks
only whether the milestones add up to the plan, which is answered from the
Outcome blocks and a `--stat`. A full re-read there would be a second code
review at session cost, over code that was already reviewed.

**Why after the sheriff, before the scribe.** The reviewer should judge the diff
that ships, security fixes included, and the sheriff's loop can still change it.
The scribe should document code no one is about to change, and a review fix
changes it.

**Why `sonnet`, always cold.** It used to run at the session's model on the
sheriff's argument, but the blind spot that argument guards against is the
author's _context_, and a cold dispatch already holds none of it. What's left
is the tier, and the review now runs on every milestone, twice (one per axis),
plus once per plan: at Opus that was the dearest recurring gate in a run. The
sheriff stays on `opus`, because its misses ship and nothing later
catches them; a review miss is drift the walkthrough and the sign-off still
surface.

**Why acceptances live in the plan, not in the code.** Scope and plan fit only
mean something inside the plan that set them. A marker saying "accepted scope
creep" is noise to every later reader of the file. The Review line carries the
anchor and the reason, which is everything the sheriff's marker carries, and
it's the expiry rule's input. Standalone has no plan, so it has no accept either:
a re-raise there is honest, not a bug.

**Why the sheriff takes a pull request as well as paths.** A security read
needs no stated intent: a snapshot of existing code is still a fair audit, so
paths and ranges stay. A pull request adds a description, which turns some
`ambiguous` findings into `confirmed` ones. Both commands resolve a PR through
the same steps, so they read it the same way. They stay separate commands
because one is a plan-fit judgment and the other a security one.

**Why standalone review takes a pull request link, not paths.** The reviewer's
question is whether a diff matches what it set out to do. A path snapshot has no
diff and no intent, and `sheriff` and `refactor` already read code as it stands.
A pull request has both: the diff, and the title, description and closed issues
that stand in for a plan.

**Why a link and not a number, and a scratch clone.** The user reviews pull
requests across many repositories from one machine. A number means nothing
without a repository, and the working directory usually isn't the right one. A
link carries its repository. The clone sits in the OS tmpdir, so the user's
checkouts are never touched.

**Why proposed comments, posted only on a pick, and never a verdict.** The
comments go out under the user's GitHub name, so each one is the user's to
send, edit or drop. They're drafted the way a colleague would write them,
without finding ids or tool branding, because that is who signs them. One
`COMMENT` review keeps a run to one notification for the author, and inline
placement puts each point next to its code. `APPROVE` and `REQUEST_CHANGES` are
judgments the user gives on GitHub, not a side effect of a report. There's no
remediation in this mode: it's someone else's branch, possibly in someone else's
repository.

**Why traceability defines scope creep.** "Did they need this?" can't be
answered from a diff. "Does this hunk trace to a criterion, a Contract or the
Goal, or is it forced by one that does?" can. When a hunk is forced in a way the
reviewer can't demonstrate, the finding is `judgment` rather than `confirmed`,
because the author may have seen a reason the reviewer can't.

**Why maintainability is capped at medium.** `high` stops the run, and stopping
an unattended run is only worth it for something the next milestone will build
on. A misplaced helper costs the next change, not the next milestone. If one
could stop a run, the user would learn to skip the stops.

**Why remediation tier follows the category.** Removing an untraced export is
mechanical. Bringing a delivery back to its Contract is a design call. A fix
that changes a Contract or spans more than five files is rework of the plan, so
it goes to `replan` and not into a two-round patch loop.

**Why the sheriff rechecks a review fix, and the chain ends there.** A refactor
done for consistency can drop a guard and still pass every test. The sheriff
reads only that diff, which is cheap. Ending on the sheriff, with no second
reviewer pass over a security fix, keeps two agents from correcting each other
forever. The security fix is already scope-checked by file.

**Why the sign-off is rendered by the main thread.** The agent sees its own
report. The sign-off also needs the other gates' evidence and the user's
decisions from the walkthrough. Keeping the agent's output typed and having the
main thread render the summary means neither one has to be shaped for the other.

**Why always on inside `execute`, with no switch.** It began opt-in, like the
scribe, because it runs unattended and can stop a run or commit fixes. It
graduated: the cross-ticket drift it finds (one ticket returning `null` where
the next expects a throw) is what no per-ticket gate can see, and an opt-in
gate is a gate most runs skip.

## `agy` roles — experimental

**Why `agy` replaces the sheriff and the reviewer rather than seconding them.**
A second opinion doubles the cost of every gate and leaves the user arbitrating
two reports. Replacing is the experiment worth running: does another model hold
up as the gate? The known cost, accepted, is that a finding `agy` misses ships
without a second model reading it. Three things bound that: the probe (no silent
unavailability), the fallback invariant (no gate is ever skipped), and the
parity evals. If production shows misses, the step back is a flag, not a code
change.

**Why the agent file is `agy`'s whole brief.** A separate role description for
`agy` would be a second contract that drifts from the first. Telling it "you are
`qoq-sheriff`, read its file" means every edit to an agent reaches both engines,
and the return is the same typed YAML, so routing, remediation and recording
read it unchanged. Live testing caught every planted issue this way, with axis
discipline intact.

**Why a script decides what's usable.** "Malformed" and "fallback" read by eye
would mean different things on different runs, and the fallback matrix eval
needs one answer per envelope. `agy-validate.mjs` applies the whole outcome table,
so prose only says what to do with each verdict. It checks key presence and enum
values, not a full YAML parse: skill scripts import nothing, and the drift test
binds its tables to the agent files' own **What you return** blocks.

**Why every non-validated outcome is the native agent, cold.** `agy` is an
optional accelerator in front of a path that already works. An outcome that can
end a phase ("proceed without it") would make the flag change whether a gate
runs. Passing partial `agy` findings into the fallback brief would anchor the
replacement judgment on an unverified one, so nothing carries over. Unknown
outcomes are failures for the same reason: a new error code must never read as
a clean sweep.

**Why a clean result with a denied action isn't used.** Over ACP a refused tool
call goes back to the model, which can still answer `clean` having never read
what it asked for. Only an empty answer is raised as `ACTION_DENIED` by the
client, so the validator checks `deniedActions` on a `clean` sheriff or review
and a `none` test advisor. Findings and cases are used: they claim no absence.
The follow-up's envelope carries its own `deniedActions`, so a second answer
with nothing refused is accepted.

**Why the probe isn't the bridge's `status`.** `status` boots a daemon and never
touches `agy`, so it answers `ok` with no `agy` installed. The probe runs
`agy --version` instead, and checks the allowlist: `agy` stands in for agents
that `agent-guard.mjs` fences, and its own allowlist is the only fence it has.
`find` is out because `agy` matches by prefix and can't refuse `-delete` the way
the guard does. Sign-in isn't probed. `AUTH_ERROR` arrives on the first call
and downgrades the run there.

**Why one session per phase, and a `reset` before a recheck.** A session that
lived across milestones would grow its token cost with every call and let one
stuck conversation spoil the rest of the run. Within a phase, a question's
answer or a malformed return's follow-up resumes the conversation: it's the same
task. A recheck judges the fix to a finding, and the native rule (judges are cold)
applies to `agy` too: `reset` drops the conversation and keeps the daemon.

**Why `agy` replaces the architect too, with no Claude check.** A first cut
had `agy` propose and `qoq-architect` verify each Contract in `mode: verify`.
Verify cost about as much as designing (eval 122: 0.76 USD of Claude for one
amend), and the mix judged neither engine: a good plan could be either model's.
So the architect is replaced like the sheriff and the reviewer. A wrong contract
is still caught where it always was: the user approves the Contracts and answers
the Unknowns, and a ticket's developer stops on a contract that doesn't hold.
The plan's **Engines** line says which engine designed it.
The architect is pinned to `gemini-4-neon-high`: its output is in every ticket,
and high matches the native architect's effort.

**Why `explore` is replaced outright.** `Explore` locates and the architect
audits what it located, so a weak locate is caught one step later by an agent
that reads files.

**Why `explore` returns a verified context pack, not prose.** Prose pointers
can't be trusted, so the main thread re-read every file they named and the
replacement saved little (eval 123). A pack carries the lines that matter, so
plan.md can say "open no file it names". `agy` names a path, a range and the
range's first line; the script finds that line and copies the excerpt from disk.
It first asked `agy` to quote the excerpt and rejected any mismatch, and a
benchmark run lost a finished exploration to a correct quote one line longer
than its range. Copying can't misquote, and the anchor still catches a made-up
location, which a bare range wouldn't. It no longer proves where a range ends.
A tree-sitter repo map or a code-intelligence index would find callers more
exactly, but each is a dependency the skill's scripts don't take. The same check
is why `agy` may fan out to its own subagents while exploring: only the returned
pack is trusted, and it is verified whatever produced it.

**Why only the failed items go back.** Re-asking for the whole pack pays for the
good items twice, and the second reply can break one that passed. After the one
follow-up, a path still failing is listed `unverified:` for the main thread to
read: one file, against a whole native `Explore` run (87 s in the benchmark).
The script merges the two replies, so no model copies an item between them.

**Why `explore` is pinned to Helium high.** High is Helium's default level.
The 33 s on the benchmark repo was measured on Hydrogen; Helium was not
benchmarked. Unpinned, it runs on whatever model the user's `agy` settings name.

**Why no `IPC_IDLE_TTL_MS` on the call.** A command that starts with an
environment assignment doesn't match the skill's `Bash(node …)` permission, so
every call would prompt. The bridge's 30-minute default is the safety net for a
missed `close`; `close` at every phase end is the lifecycle.

**Why the client links skills from Claude Code.** `agy` reads skills from its
own folders, and a skill missing there is only reported, so the role runs
without it. Installing the qoq marketplace in Claude Code already put
`codebase-design` on disk. A symlink to the newest install
makes that the whole setup, with agy's permissions the only manual step. A copy
goes stale silently, and one did: linking only when `agy` had no such skill
let folders copied into `~/.gemini/config/skills` hide every later plugin
version. So the link is always made, in `~/.gemini/antigravity-cli/skills`: when
both folders held a skill, `agy` 1.5's transcripts named that one. The old copy
stays where it is, unused. The client records each link it makes
(`.qoq-links/`), because a link's target alone can't say whose it is, and it only
ever replaces its own.

**Why loading is proven from the transcript.** A file on disk says nothing about
what the model read. After a slash command `agy` either pastes the skill into the
prompt or adds only its path, by model (Helium only ever got the path), and then
the model has to open it. Both leave the text in
`transcript_full.jsonl`, so "loaded" means the installed `SKILL.md`'s own text is
there, in the block or in a `read_file` result. Checked against 140 real runs on
2026-12-27: 139 loaded, and one cancelled turn unknown. The format is
undocumented, so "not loaded" needs positive evidence: a finished turn, a known
block that offered the skill, and no read. Everything else is `unknown` and
changes nothing, or an `agy` update would send every role to Claude.

**Why a role's skills are its agent's `skills:`.** The reviewer roles used to load
`code-review` on `agy` only, and nothing said why. The native reviewer doesn't:
the main thread invokes the base and pastes its smell baseline into the Standards
brief, which `agy` gets verbatim. The base also tells its reader to spawn the two
axes, which one axis can't do. A test now fails when the two lists differ.

**Why the sheriff runs on Neon and the reviewer on Helium.** Pre-warming agy
was measured first: a cold start is about 3 s of a 99 s sheriff call, and the
rest is the model thinking (17k of 20k output tokens). So the lever is effort,
not the process. Over 5 parity runs per role on the seeded fixtures, `medium`
passed every assertion that the default did, took 34–45 s instead of 77–107 s and
used about 40k tokens instead of 60k, and its judgement calls were steadier
(the session finding was ambiguous 5/5, as native calls it, instead of a 3/2
split). Real code changed the sheriff's answer. On `packages/cli/src`, native
found 4 issues per run, while agy found 1 at `medium` and 1 at its default effort.
`gemini-4-neon-high` found 4, three of which native also found, plus one native
missed. It takes about 7 minutes a pass instead of 1.5, a price worth paying for
the one gate whose miss nobody else reads for. The reviewer was on Neon too, after
PR #16: `medium` returned no spec findings and one standards finding, where native
returned 5 on each axis and Neon 4 and 5. Both axes are now pinned to
`gemini-helium-high` by the maintainer's choice; Helium has not been measured
against those numbers. A Neon
pass took 345–438 s, too close to the foreground Bash cap of 600 s for a large
diff, so the dispatch runs in the background and the bridge's turn timeout is 900 s.

**Why the validator rejects two YAML slips.** In the same runs, 3 of 15 agy
returns weren't valid YAML: a plain value holding `: `, or `\'` inside single
quotes. The line-based validator read them fine, but a strict reader can't. A
prompt line asks for the quoting, and `yamlSlip` turns a slip into the one
follow-up. With both in place, 15 of 15 returns parsed. Both checks read only
what they guard: on real code Neon's sheriff wrote a finding about `file://` URLs
and a literal `\` before a doubled `''`, both valid, so the link check reads only
a location's `file:` or `path:` value, and the quote check walks the quoted
value the way a parser does.

**Why nothing scores `agy`.** A per-role scorecard (fallback rates, escaped
findings, downstream contract misses) was built and dropped before release.
Whether `agy` holds up in a role is the user's judgment, and numbers would
dress it up as a verdict nobody had agreed thresholds for. What the retro needs
is attribution: every Log line and advisory from an `agy`-run agent says
`<agent>@agy`, a lesson quotes its Log line, and the user reads which engine was
behind it. The problems `unstable.md` reports are for fixing the transport and
the prompts. They carry no count of clean runs, so they aren't a score either.

**Why ACP is the default and the bridge an opt-out.** `agy acp` speaks the
Agent Client Protocol (JSON-RPC over stdio). It replaced `agy -p` behind the
IPC bridge as the default once a real A/B came out even. On a sheriff snapshot
of `evals/fixtures/repo`, 2 runs per transport took about 90 s on both, and all
four returns were byte-identical. A trivial prompt took 5–11 s on both. Speed
was a tie, so integration cost decided it. The bridge is ~1,480 vendored lines
with a daemon, a socket, heartbeats and an idle TTL. The ACP client is one
process per call on a published protocol. `future.unstable_skill_agy_transport:
'ipc'` brings the bridge back for every role at once, for comparison, because
comparing per role would mix two variables. ACP's token counts include cached
input, so they aren't comparable with the bridge's.
`agy-acp.mjs` takes the bridge's payload and prints the bridge's envelope, so
the validator, the verdict table and every reference don't change. The only
difference is the transport. The bridge's helpers (the prompt compiler, the
error classifier) are copied into it: the bridge is vendored from another
project and runs on import, so it can't be shared. What is qoq's own, the skill
links and the proof, sits in `agy-skills.mjs`, which both import.

The payload goes by `--payload-file`, not a `<` redirect. A redirect from a
missing file fails in the shell before Node starts, so the validator reads an
empty envelope and calls it `BRIDGE_FAILURE`, which turns `agy` off for the run.
The client reports the same mistake as `BAD_PAYLOAD`, a fallback for that one
call, since the transport itself works.

There's no daemon: each `send` spawns `agy acp`, runs one prompt turn and
exits. A follow-up `session/load`s the sessionId the last send filed in
`/tmp`, and `reset` and `close` delete that file. A 2026-12-08 spike against
agy 1.5.26 showed what ACP needs from the client:

- `session/set_config_option` sets `mode` to `plan`, sets `model`, and sets
  `thought_level`. agy -p's `gemini-4-neon-high` becomes model `gemini-4-neon`
  plus level `high`.
- In plan mode, agy refused a shell `touch` without asking for permission.
- `session/load` works across processes, and its history replay is discarded.
- A leading `/skill` still expands.

Unlike `agy -p`, `agy acp` asks the client before running a command that's
already on the allowlist. In the first real run it asked before `ls -la`.
Rejecting everything ended the sheriff in `ACTION_DENIED` after 13 s, while
IPC passed. So the client answers the way headless agy would:

- It allows once any single, unchained command whose head is on the allowlist.
  The probe has already refused any allowlist that could write.
- It rejects everything else, and records each rejection as a denied action.
  An empty answer after a rejection is `ACTION_DENIED`, as on the bridge.

The client advertises no `fs` or `terminal` capability. Attribution is
`<agent>@agy` on the default and `<agent>@agy:ipc` on the bridge. That keeps the comparison in
the user's hands, the same way the "nothing scores agy" rule above does. If the
installed agy lacks `acp`, the run drops to the bridge instead of to Claude:
only the transport is missing, and agy itself still works.

## `feedback`

**Why it asks at the end of a run as well as being a command.** Users rarely go
looking for a way to give feedback. They complain when something didn't work, in
the moment, and a command they'd have to remember misses that moment. The
command is there for anyone who wants it. The question is what actually collects
most of the feedback.

**Why a feature run never asks.** Its session runs in the background, and
every question goes through the chief of staff to the user. "Did `/qoq execute`
do what you needed?" once per repo is noise relayed N times, about runs the user
never watched. The chief of staff's own session is where the user is.

**Why weekly, and every time after a bad ending.** Asked after every `fix`, the
question becomes noise and gets skipped by reflex. A run that ended on a FAIL, a
`blocked` ticket or a stop is when an answer says the most, so it's always due
then. The stamp is per machine, not per project, because the question is about
qoq, and someone working in five repos shouldn't hear it five times a week. A
usage count could replace the week later. The script owns the rule, so it's a
one-line change.

**Why the dialog, not a question in prose.** Claude Code's question dialog
answers with a number, so Star, Bug, Feature or Skip is one keypress. The
built-in `/feedback` survey can't be triggered from a skill.

**Why a star, a bug or a feature, and no rating.** Feedback used to be a
category and a line of text in a private sink, and a Yes recorded `satisfied`.
Nobody could reply to one or see that it was already known. A GitHub issue can
be answered and +1'd, and a star says the run was fine.

**Why a preview, when the user asked to give feedback.** The issue is public,
under their name, and its text is a rewrite of what they said, so they see
exactly what goes. The question names `ladamczyk-it/qoq` for the same reason:
unlike `/qoq feedback`, nobody at the end of a run chose to give any.

## `compress`

**Why `compress` sits on [`writing-for-agents`](https://github.com/mattpocock/skills/tree/main/skills/productivity/writing-for-agents).** Its principles — one source of
truth per meaning, the environment as a cache, sediment, pointer wording, leading
words, positive phrasing — are the vocabulary `compress` was already judging in,
written down better and maintained by someone else. `compress.md` keeps only what
is specific to this command: the one test, the literal check, headings as an
API, and the rule that a behaviour's specification never gets terser than it is
true. It's invoked on the main thread, like `grilling`, because `compress` has no
agent to preload it into. The two conflicts are named where they arise:
positive phrasing never softens a hard guardrail, and a leading word replaces a
restatement, never a fact.

## Test conventions

**Why [`tdd`](https://github.com/mattpocock/skills/tree/main/skills/engineering/tdd) is the base.** What
a good test is, where seams go, when to mock and the anti-patterns are not
QoQ-specific, and a maintained skill states them better than a second copy here
would; the copy also went stale on its own, independently of the original.

**Why the house rules are `.claude/rules/` files, not skill text (2026-12-25).**
A test written outside a `qoq` run needs the same rules, and a skill reference
only reaches the agents a run dispatches. Path-scoped rules load in any session,
custom subagents included, when a matching file is read or written.
`test-conventions.md` keeps what needs the skill: the `tdd` base and the stderr
baseline, whose script lives in the skill. The enforced lint items were dropped,
because the gate reports them. The accepted cost: a project with the skill and
without the rules has only `tdd`. `qoq doctor` copies the examples in
`assets/rules/`, which is how a project gets them.

**Why `qoq.md` restates the stderr comparison (2026-12-25).** Outside a run
nothing compared against a baseline, so a change could add warnings and still
pass the gate. The rule sits in the always-loaded `qoq.md` because a
path-scoped test rule never loads for a source-only change. It is prose because
a copied rule has no stable path to `stderr-new.mjs`.

**Why new stderr ignores numbers, hex ids and paths.** The digest groups that
way and keeps the first message it saw, so an exact match read a changed request
duration as a new message and stopped the run (learning record #133).

**Why UI specs select by `data-testid`, against Testing Library's own advice.**
Testing Library ranks role queries first, so that a test doubles as an
accessibility check. Here the cost of that is higher than the gain. A role query
breaks when a designer changes copy, a heading level or a translation. That
failure is about markup and says nothing about behaviour, and an agent's cheapest
fix is to rewrite the assertion. A test ID changes only on purpose. Accessibility
still gets role queries, but only where a criterion asks for it, so the check is
deliberate rather than incidental. Adding a test ID is the one source edit
`qoq-tester` may make, because an attribute nobody renders can't be where a
production bug hides.

**Why specs never assert copy or versions.** Both belong to someone who isn't
looking at the tests: translators and designers own copy, and npm and the
lockfile own versions. When either changes, the spec goes red with nothing
broken, and an agent's cheapest fix is to paste in the new value. After a few
rounds of that, the assertion only proves that someone updated it. Asserting
an i18n key keeps the check on the wiring, meaning the right string was asked
for, and that is the part the code under test owns. The repo's own suite
dropped a version pin for the same reason.

**Why the stderr digest only blocks what's new, and why it's only recommended.**
A warning-free suite is the goal, but a repo that adopts the reporter often
starts with a long list of entries. If every entry blocked, the first ticket would
inherit all of them and either never finish or learn to mute stderr. So each
check compares against a baseline taken before the work started: `qoq test`
asks about the old entries the way it asks about red specs, and `qoq execute`
accepts them mid-run and puts them on record. Comparing by the first line of a
message plus its files, rather than by count, is what keeps a new test that
legitimately calls a known-noisy path from failing. Installing the reporter edits
the project's build config, which is the user's call, so the skill only
recommends it and turns the check on when it finds the reporter configured.

**Why `tdd` is resolved when it's needed and missing is a stop.** Same rule as
`grilling` and `ponytail-review`: the available-skills list is in context and
never out of date, while a cached path goes stale the
moment a plugin update moves its cache directory. Unlike those two, there is no
proceed-without: `grilling` and `ponytail-review` each remove one pass from a
run that still delivers, but without `tdd` every spec the run writes has lost
the rules it was meant to be written to, and nothing downstream would notice.
All three are plugin dependencies of qoq, so the stop only fires for a skill
copied into `.claude/skills/` by hand, which gets no dependencies.

**Why `tdd` reaches the agents through `skills:` frontmatter, not the
orchestrator.** The first version invoked `tdd` on the main thread just to learn
its directory. An eval run of `qoq test` showed the cost: with `tdd`'s red →
green loop in context, the orchestrator wrote the specs itself, and no tester,
gate or refactor ran. `tdd`'s instructions are for whoever writes the test, so
only the agents get them. A second version had `scripts/tdd-path.mjs` resolve the
directory from the plugin cache and pass three paths in every dispatch. Claude
Code's subagent `skills:` field replaces both: `qoq-developer`, `qoq-tester` and
`qoq-test-reviewer` list `tdd`, and Claude Code preloads its `SKILL.md` with the
base directory `tests.md` and `mocking.md` are read from — resolved by the same
resolver that builds the available-skills list, so nothing in this skill parses
`installed_plugins.json` or guesses precedence. A probe confirmed both a bare
`tdd` and `mattpocock-skills:tdd` resolve to the plugin's copy. The list check
stays, ahead of any dispatch: an entry that doesn't resolve starts the agent
without the skill, silently, and a disabled plugin still has its files on disk.

## Code conventions

**Why names, not comments, carry the what.** A comment that restates the code is
a second copy of it, and only one of the two copies gets updated. A name is the
one copy that the compiler, the reviewer and every call site see. So the skill
pushes meaning into names, and `qoq-scribe` is left with what only prose can
hold: decisions, edge cases, constraints. That's also why the scribe's docs can
stay short.

**Why the principle and not a rulebook.** Casing, allowed abbreviations and name
length are mechanics, and mechanics belong to the linter, where they're checked
on every run. The one exception is the TypeScript prefixes, which Oxlint can't
check, so `qoq-code-ts.md` states them.

**Why the rules are `.claude/rules/` files, not skill text (2026-12-25).** Code
written outside a `qoq` run needs them too, and a path-scoped rule loads in any
session. `code-conventions.md` keeps what needs a run: recording a removed comment
and the unattended guard. The accepted cost: a project with the skill and without
the rules has no test for when an old comment may go.

**Why an old comment is evidence.** The commit, ticket or conversation that
explains a decision is often gone by the time someone reads the code, and the
comment is what's left. Every deletion pass — a developer's rename,
`ponytail-review`'s whole job, a compress instinct — sees it as clutter. So
removal needs a reason that holds on its own (false, or now carried by a name,
type or test), the text is quoted into the commit body so history keeps it, and
nobody removes one unattended.

## `init`

**Why the CLI answers for its own questions.** `--init` needs a terminal, which
an agent hasn't got. A question list written into the skill would be a second
wizard, stale from the first new prompt, so the CLI replays its own handlers from
an answers file instead.

**Why `--answers` refuses an existing config.** The wizard rebuilds the file from
nothing. A person at a terminal chose that; an agent's run would drop
hand-written keys and `@todo` comments with nobody watching.

**Why `init` recommends every optional tool.** The wizard's defaults are off,
and an agent that fills answers from the repo alone would hand back a gate with
half its checks missing, without the user ever seeing the choice.

**Why the old setup is read before the write.** Setup overwrites
`eslint.config.js`, the Stylelint and formatter configs. Effective rules can't be
reconstructed afterwards without them, and the packages they import are still
installed.

**Why a file disable is recommended over a config off.** It touches more files
and stops there. A rule turned off in the config lets the same problem be written
anywhere.

**Why "a verdict", not "clean".** Demanding exit 0 turns setup into a cleanup of
the whole codebase, which is `fix` and `refactor`'s work.

## `doctor`

**Why the examples are copied, never symlinked.** A rule is the project's to
edit, and a link into a plugin cache breaks on the next update and can't be
committed.

**Why the footer is a hash of the example, not a version.** A version changes on
every release, so it would ask about rules nothing touched. The hash changes only
when the example does. It can't say what changed, so the run compares the new
example with the project's rule and asks; keeping a base copy of every example to
merge three ways was more state than two questions a year are worth.

**Why all of `.qoq` is ignored.** Everything in it is one machine's working
state. The cost is that a plan has no git history, so `replan` copies the
directory before it rewrites it.

**Why the script stops at files.** `.gitignore`, `settings.json`, the moves and a
first copy have one right answer and a way to lose data, so they are code with
tests. Merging rules, drafting structure and renaming specs need the project read
and the user asked.

## A plan under a feature

**Why the protocol lives in `qoq`, not in `qoq-fullstack`.** Repo sessions run
plain `qoq plan` and `qoq execute`, so those are what write the **Serves**
column and obey `<repo>:M<N>`. `execute` asks `feature-status.mjs` before each
milestone, so a repo session can't start work the feature hasn't unblocked,
even if the chief of staff is dead. The dependency goes one way:
`qoq-fullstack` depends on `qoq`, and nothing in `qoq` names it. The rationale
for the chief of staff itself is in [qoq-fullstack-design.md](qoq-fullstack-design.md).

**Why a feature run reports after every ticket, gate and stop, and never ends a
turn silently.** A background session's final text reaches nobody, and only a
`SendMessage` gets to the chief of staff. A rule saying only _how_ to report
let four ticket commits go by unreported in a real run (learning record 30,
2026-11).

**Why an external skill's report never ends the turn.** Skills such as
`ponytail-review` and `code-review` format their output for a person reading
that turn. Inside a qoq run, and above all an unattended one at
`--decisions auto`, printing it as the final text ends the run mid-gate. In
that same record 30 run, that's how a milestone gate stalled.
