---
name: qoq
description: Guarded delivery loop and quality gate for JavaScript/TypeScript repos — `init`, `fix`, `refactor`, `bump`, `plan`, `replan`, `execute`, `test`, `compress`, `document`, `mermaid`, `sheriff`, `review`, `feedback`, `doctor`. Use it whenever the user wants qoq set up or existing lint and format config moved into it, lint or formatting cleaned up, dead code removed, a branch checked before merge, duplication refactored, dependencies bumped or vulnerabilities fixed, a spec broken into tickets, a stalled plan reshaped, an approved plan (file, Jira, Linear, Trello) executed or resumed, tests written for existing code, CLAUDE.md or skill docs made terser, the why behind code written down, a Mermaid diagram drawn, a change checked for security problems, a pull request reviewed, feedback sent to qoq's maintainers, or qoq files and rules repaired or updated after an upgrade. Trigger it even when the user never says "qoq".
argument-hint: '[init|fix|refactor|bump|plan|replan|execute|test|compress|document|mermaid|sheriff|review|feedback|doctor] [scope]'
allowed-tools:
  - Read
  - Write
  - Edit
  - Grep
  - Glob
  - Agent
  - Skill
  - AskUserQuestion
  - Bash(npm run:*)
  - Bash(npm test:*)
  - Bash(npm install)
  - Bash(npm ci)
  - Bash(npm view:*)
  - Bash(npx qoq:*)
  - Bash(git clone:*)
  - Bash(node ${CLAUDE_SKILL_DIR}/scripts/*)
  - Bash(node "${CLAUDE_SKILL_DIR}/scripts/*)
  - Bash(git status:*)
  - Bash(git ls-files:*)
  - Bash(git log:*)
  - Bash(git diff:*)
  - Bash(git add:*)
  - Bash(git commit:*)
  - Bash(git branch:*)
  - Bash(git switch:*)
  - Bash(git push --no-verify -u origin:*)
  - Bash(gh pr create:*)
  - Bash(gh pr edit:*)
  - Bash(gh stack link:*)
  - Bash(git apply:*)
  - Bash(git revert:*)
  - Bash(git symbolic-ref:*)
  - Bash(git merge-base:*)
  - Bash(git fetch:*)
  - Bash(gh pr view:*)
  - Bash(gh repo clone:*)
  - Bash(gh issue view:*)
hooks:
  PreToolUse:
    - matcher: Bash
      hooks:
        - type: command
          # CLAUDE_PLUGIN_ROOT is the plugin root when installed as a plugin, and the
          # skill dir itself for a project skill (.claude/skills/qoq). Fails closed.
          command: |
            f="$CLAUDE_PLUGIN_ROOT/skills/qoq/scripts/npx-guard.mjs"; [ -f "$f" ] || f="$CLAUDE_PLUGIN_ROOT/scripts/npx-guard.mjs"
            node "$f" || exit 2
---

# QoQ — quality over quantity

Fifteen commands, fourteen agents.

**This file routes.** Each command's reference owns its rules — read the one you
need, not all of them. A run starts at [Entry](#entry).

| Command    | Does                                                            | Reference                                        |
| ---------- | --------------------------------------------------------------- | ------------------------------------------------ |
| `init`     | create or update `qoq.config`, migrate old setup                | [references/init.md](references/init.md)         |
| `fix`      | check/fix loop over tool findings, ends on PASS/FAIL            | [references/fix.md](references/fix.md)           |
| `refactor` | green base, then four judgement assessments over a scope        | [references/refactor.md](references/refactor.md) |
| `bump`     | analyse dependencies, pick, then apply one patch at a time      | [references/bump.md](references/bump.md)         |
| `plan`     | requirements → an approved plan directory under `./.qoq/plans/` | [references/plan.md](references/plan.md)         |
| `replan`   | an existing plan, reshaped — delivered work stays frozen        | [references/replan.md](references/replan.md)     |
| `execute`  | an approved plan, local or imported → delivered milestones      | [references/execute.md](references/execute.md)   |
| `test`     | unit/integration coverage for code that already exists          | [references/test.md](references/test.md)         |
| `compress` | strip agent-facing markdown to what an agent acts on            | [references/compress.md](references/compress.md) |
| `document` | _experimental_ — the why, as JSDoc, agent-owned `./docs`        | [references/document.md](references/document.md) |
| `mermaid`  | a validated Mermaid chart — printed, or written to a doc        | [references/mermaid.md](references/mermaid.md)   |
| `sheriff`  | security judgment on a change — typed findings, remediated      | [references/sheriff.md](references/sheriff.md)   |
| `review`   | a delivery or PR judged against its intent — typed findings     | [references/review.md](references/review.md)     |
| `feedback` | what the user thinks of a command or agent → the maintainers    | [references/feedback.md](references/feedback.md) |
| `doctor`   | set up or repair the project's qoq files and `.claude/rules/`   | [references/doctor.md](references/doctor.md)     |

What this skill knows about the _qoq binary_ — invocations, flags, report
location, the digest scripts, and which command or agent may run which — is
[references/cli.yaml](references/cli.yaml). Open it when you need it.

## Project commands

The project's `.claude/rules/qoq-scripts.md` holds its commands: test (full suite),
`test:one` (one file, `{file}` standing for its path), `build`, and the test
runner with its `globals` setting. It loads into every session and agent, so no
dispatch passes them.

Without the file, `npm test` and `npm run build` stand if `package.json` has
those scripts. Anything else a command needs is a question for the user, and the
answer goes into `.claude/rules/qoq-scripts.md`, created if missing, so it is asked
once. Never run the full suite in place of a missing `test:one`: ask. A command is the project's own script, verbatim. An `npx` line in the file
is not usable, the hook blocks it: ask for a `package.json` script that wraps it
and write that instead.

**A missing `qoq:check` or `qoq:fix` script has one answer: add it.** Offer
`"qoq:check": "qoq --check"` or `"qoq:fix": "qoq --fix"` in `package.json`.
Don't take another script in its place. A decline stops the command: there's no
gate to run.

## Standing rules

These hold in every command. Each command's reference assumes them rather than
restating them.

**Never assume a default.** Anything unclear is a question for the user, not a
sensible guess with a note afterwards — a guess that looks plausible is worse
than a stop, because nobody notices it. Subagents can't ask, so an agent on any
doubt **writes nothing and returns the question**: a half-written artifact is
indistinguishable from a stale one on the next run. The caller asks and resumes
it with the answer.

**`npx` is for `qoq` and nothing else.** Every other command is the project's own
script, verbatim — `npm test`, `npm run build`, `npm run test:execute -- {file}`.
This skill's `PreToolUse` hook blocks any other `npx`, in agents too, for the
rest of the session.
Never compose `npx vitest …` or `npx tsc …` out of a dependency spotted in
`package.json`: that invocation skips the project's config, flags, and setup
files, and it is plausible enough that nobody notices it was invented. A project
with no script for something is a project that has to be asked.

**Nothing that writes runs in parallel.** Not tickets, not test slices, not
patches, not anything that edits or commits. Every check that matters is an
attribution question — "did _this_ change break it?" — which a second agent
writing concurrently makes unanswerable. Read-only agents may run together
where a reference says so (`review`'s two axes, `bump`'s bumpers); `refactor`'s assessments stay
sequential for their own reason ([references/refactor.md](references/refactor.md)).

**An agent that reports never fixes.** `qoq-bumper`,
`qoq-designer`, `qoq-architect`, `qoq-test-reviewer`, `qoq-sheriff`, `qoq-reviewer` and `qoq-retro` return findings and edit
nothing. An agent permitted to do both will quietly do both, and the finding
disappears into the diff instead of reaching the user. Where an agent's tools
are wider than its contract, `scripts/agent-guard.mjs` closes the gap as a
`PreToolUse` hook in its frontmatter: a shell allowlist for
`qoq-bumper`, `qoq-sheriff` and `qoq-reviewer`, test files only for
`qoq-tester`. A hand-back that quotes the guard is a contract question for the
user, never a reason to re-dispatch as `general-purpose`.

## Agents

Fourteen, in `agents/`. Each one's model is in its own frontmatter, so pass none
at dispatch. Only `qoq-developer` has none: it takes the ticket's tier, passed
at dispatch. Never pin a tier on it.

A dispatch usually runs in the background, and its return arrives as a
notification in a later turn. Wait for that notification before the step that
needs the return, and never act on a guess at what it will say.

| Agent               | Job                                                         |
| ------------------- | ----------------------------------------------------------- |
| `qoq-bumper`        | read a changelog, find what lands here — one per package    |
| `qoq-architect`     | contracts · surface · risks · unknowns — one per plan       |
| `qoq-developer`     | one ticket, red → green per criterion — one per ticket      |
| `qoq-test-reviewer` | do the specs test the criteria — one per ticket, pre-commit |
| `qoq-tester`        | write the specs for one slice — one per slice               |
| `qoq-refactorer`    | green base, assessments 1–3, every apply — one per refactor |
| `qoq-designer`      | stack → smells → patterns — `refactor`'s assessment 4       |
| `qoq-scribe`        | the why, as comments and docs — one per run or milestone    |
| `qoq-artist`        | a validated Mermaid chart, or a reasoned decline            |
| `qoq-sheriff`       | logic-level security findings — one per sweep or recheck    |
| `qoq-reviewer`      | spec · standards axes, in parallel — per milestone or plan  |
| `qoq-retro`         | lessons from retries — per retried milestone, then the plan |
| `qoq-pr-manager`    | stacked PRs — per milestone                                 |
| `qoq-migrator`      | old tool configs → `qoq.config` — `init` only               |

Entry copies them into the project's `.claude/agents/`, because an agent file
inside a skill is registered by nothing, and Claude Code picks that directory up
on its own a moment later. It also deletes the copies of agents this skill has
stopped shipping, so nothing stays dispatchable with a contract that no longer
exists. Do what `entry.mjs`'s **agents** section says: it decides whether a fresh
install is a question or an end-of-run line, and on the one run where an agent
isn't registered yet it prints the `general-purpose` fallback to dispatch
instead.

**Every dispatch passes this skill's absolute path** — the `<skill>` line under
Entry. An agent starts cold and cannot derive it, and it's what `<skill>` stands
for in every path an agent is told to run — `references/cli.yaml` included.

**Retry an agent by resuming it.** When an agent goes back at the same tier with
a digest, a verdict or an answer, use `SendMessage` to the agent that returned,
and send only what's new. It still holds the files it read and its own last
return, so sending either again pays for them twice. **Dispatch unnamed** and
resume by the id the dispatch returned: a named agent stays an idle teammate
after its work is done. Use a fresh dispatch with
the full brief instead, the way every retry worked before resume, when:

- **`SendMessage` isn't available**: it isn't in this session's tools, or the
  call errors
- **the agent is gone**: a later session, or an agent that's no longer
  addressable
- **the tier changes**: an escalation, because a resumed agent keeps its model
- **the ticket changed**: a `plan` handoff the user answered is a different
  ticket, and the old context would mislead
- **it stopped on `maxTurns`**: a partial return is a hand-back and spends an
  attempt. It's never resumed
- **the agent judges**: `qoq-sheriff`, `qoq-reviewer`, `qoq-test-reviewer` and `qoq-retro` are
  cold every time, because a primed reader shares the blind spots it should catch

Write `resumed` or `fresh` on the Log line wherever a Log records the retry.

An agent reported as `kept (edited here)` is the user's own version and stays
that way. Dispatch it like any other; it's registered.

**A tier that doesn't resolve is the user's to remap, never yours.** `opus`,
`sonnet` and `haiku` resolve through Claude Code's
`ANTHROPIC_DEFAULT_*_MODEL` settings, so a dispatch that comes back with a
model error (not found, not enabled, unavailable) means that tier has no model on
this host. Run `node <skill>/scripts/model-tiers.mjs --project <root> --failed
<tier>` and do what it prints. Don't re-dispatch on another tier to get past it,
because a dearer fallback is silent spend. Never write a model or tier choice to
memory, even a confirmed one: the settings file is the one place the user can see
it and undo it. When Claude Code substitutes a model on its own and says so,
relay its notice and carry on.

## Test and code conventions

`tdd` is the base for writing specs — what a good test is, seams, mocking, the
anti-patterns, the red → green loop.
[references/test-conventions.md](references/test-conventions.md) holds what this
skill adds on top of it. Whoever writes a test in this project reads both; the
house rules load from the project's `.claude/rules/`.
Rules for names and comments in production code load from there too. `qoq doctor`
puts them there.
[references/code-conventions.md](references/code-conventions.md) adds what a run
owes for a removed comment: its text is recorded, and `--decisions auto` removes
none. Whoever writes or tidies code reads it.

## Entry

Invoked with: `$ARGUMENTS`

`<skill>` is `${CLAUDE_SKILL_DIR}`.

1. **The head-of-run checks have already run.** This is `entry.mjs`'s output —
   the agents, any tier mapped to a dearer model, the usage
   stats, a section each with what to
   do about it. Do what the sections say.

   !`node "${CLAUDE_SKILL_DIR}/scripts/entry.mjs" --project "${CLAUDE_PROJECT_DIR}" --command "$0"`

   If the user typed `--agy`, also run `node <skill>/scripts/entry.mjs --project
   <dir> --command <command> --agy --engines-only` once. An **engines** section
   means an `agy` role is on: [references/agy.md](references/agy.md).

   Once per **top-level** run, keyed to the command the user typed. A command
   invoked from inside another inherits everything the outer run already
   established rather than re-checking — a `fix` dispatched from inside
   `refactor` is part of that refactor, not a second run. So never re-invoke this
   skill for an inner command: that re-runs every check. Instead, each time an
   inner command starts, run `node <skill>/scripts/stats.mjs <inner> --project
   <dir>` once, with the same `<dir>` the entry ran with (it counts that run and
   does nothing else), then
   open its reference. Exit 1 there means consent went unanswered at the top, so
   carry on without asking. Don't report what it prints.

2. **No command given** → the output above is a single `command` section. Ask,
   then run the line it prints yourself.

3. **Run the command.**

4. **Then the end-of-run question**, if `learn.mjs --due` says it's time —
   [references/feedback.md](references/feedback.md). Top-level runs only.

## Who calls whom

Commands compose, but **only on the main thread**.

| Command    | Calls                                                                                                | Called by                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `fix`      | `scripts/check.mjs`, no agent                                                                        | `refactor`, `bump`, `execute`, `test`, `compress`                   |
| `refactor` | its own `qoq-refactorer` (which runs `fix`) and `qoq-designer`                                       | `bump`, `execute`, `test`                                           |
| `bump`     | `fix`, `refactor` — both per patch                                                                   | —                                                                   |
| `plan`     | `grilling` + `domain-modeling` (external), `mermaid`                                                 | —                                                                   |
| `replan`   | `grilling` + `domain-modeling` (external), `mermaid`                                                 | —                                                                   |
| `execute`  | `tdd` (external), `fix`, `refactor`, `sheriff`, `review`, `document`, `mermaid`; its own `qoq-retro` | `plan` — offered at approval, never dispatched from inside it       |
| `test`     | `tdd` (external), `fix`, `refactor`                                                                  | —                                                                   |
| `compress` | `writing-for-agents` (external), `fix`                                                               | —                                                                   |
| `document` | its own `qoq-scribe`; offers `mermaid`                                                               | `execute` — per milestone, after the gate                           |
| `mermaid`  | its own `qoq-artist`                                                                                 | `plan`, `replan`, `execute` — when `--diagrams` is on               |
| `sheriff`  | its own `qoq-sheriff`; `fix` to re-gate                                                              | `execute` — every milestone, always                                 |
| `review`   | `code-review` (external), its own `qoq-reviewer` ×2 axes; `fix`; `sheriff`                           | `execute` — every milestone and once per plan, always               |
| `feedback` | —                                                                                                    | every top-level command, at the end, when `learn.mjs --due` says so |
| `init`     | its own `qoq-migrator`; `doctor` as its last step                                                    | `doctor` — offered when there is no config                          |
| `doctor`   | `scripts/doctor.mjs`, no agent                                                                       | —                                                                   |

`compress` changes what future runs read, never what this one does, so no
command should be reaching for it mid-task.

Seven skills this one doesn't own are used, two ways. **On this thread**, looked up
in **your own available-skills list** at the moment you need it, because that
list is already in the thread's context and is never out of date: `refactor`
checks that `ponytail-review` is there before it dispatches anything; `plan` and `replan` open with `grilling`, the interview that closes the
gaps in a set of requirements before they become invented acceptance criteria,
with `domain-modeling` writing down the terms and decisions it settles;
`compress` judges every cut against `writing-for-agents`; `review` frames its
two axes on `code-review` and pastes its smell baseline into the Standards one. **Preloaded into an
agent** by its `skills:` frontmatter, never invoked here: `tdd` under every spec
`execute` and `test` write, `codebase-design` under `qoq-architect`'s
contracts, and `ponytail-review`, `refactor`'s assessment 3, under
`qoq-refactorer`. All seven normally arrive with qoq as plugin dependencies; each
reference states what to do when one is missing anyway. An external skill's
output format is written for a person reading that turn. Inside a qoq run its
findings are the next step's input, never the turn's final text, so carry on to
the step that called it.

## Usage

**Scope is positional, everywhere.** One spelling across all fifteen commands, so
nobody has to remember which one took a flag. `mermaid`'s is a description,
not a path.

| Invocation                                     | Scope                                                  |
| ---------------------------------------------- | ------------------------------------------------------ |
| `/qoq init`                                    | the whole project                                      |
| `/qoq fix`                                     | `qoq.config`'s `srcPath`                               |
| `/qoq fix src/auth/token.ts`                   | those files only                                       |
| `/qoq refactor`                                | `qoq.config`'s `srcPath`                               |
| `/qoq refactor src/modules/npm`                | those paths only                                       |
| `/qoq refactor --decisions auto <paths>`       | unattended: apply the mechanical tier, advise the rest |
| `/qoq bump`                                    | every outdated dependency                              |
| `/qoq bump --scan`                             | also vulnerable ones, via `qoq scan` — experimental    |
| `/qoq plan <requirements file or description>` | —                                                      |
| `/qoq plan <requirements> --tool jira`         | also raise the tickets there — experimental            |
| `/qoq plan <requirements> --diagrams`          | also chart the plan before approval — experimental     |
| `/qoq replan .qoq/plans/<plan>/`               | that plan only — refuses on uncommitted changes        |
| `/qoq execute [.qoq/plans/<plan>/]`            | omitted → ask, unless exactly one plan is approved     |
| `/qoq execute <plan> --base develop`           | start branch for its stacked PRs — else it asks        |
| `/qoq execute --source jira`                   | import a milestone from there, run it — experimental   |
| `/qoq execute <plan> --session-limit 60`       | stop before spending past 60% of the 5-hour limit      |
| `/qoq execute <plan> --session-limit-agy 80`   | cap one engine only: `-agy`, or `-cc` for Claude       |
| `/qoq execute <plan> --weekly-limit 80`        | same for the 7-day limit; no flag, no limit            |
| `/qoq execute <plan> --docs`                   | also document each milestone — experimental, opt-in    |
| `/qoq test <what to cover>`                    | —                                                      |
| `/qoq compress`                                | every `CLAUDE.md` and `AGENTS.md` git tracks           |
| `/qoq compress docs/ skills/qoq/references`    | those paths only                                       |
| `/qoq document`                                | files changed since the merge-base with the default    |
| `/qoq document src/auth`                       | those paths only                                       |
| `/qoq mermaid <description>`                   | print the chart                                        |
| `/qoq mermaid <description> --to docs/a.md`    | write it there — created, or appended                  |
| `/qoq mermaid <description> --to docs/a.md#x`  | at the end of the section whose anchor is `x`          |
| `/qoq sheriff`                                 | files changed since the merge-base, as they stand      |
| `/qoq sheriff src/auth 'src/**/*.ts'`          | a snapshot of those paths — intent not judged          |
| `/qoq sheriff main..HEAD`                      | that range's diff, no plan — intent not judged         |
| `/qoq sheriff <PR link>`                       | any repo's PR, security → proposed comments            |
| `/qoq review <PR link>`                        | any repo's PR vs its description → proposed comments   |
| `/qoq sheriff\|review <scope> --agy`           | on Antigravity, Claude the fallback — experimental     |
| `/qoq plan\|replan <…> --agy`                  | agy explores and designs — exp.                        |
| `/qoq feedback`                                | asks which command or agent it's about                 |
| `/qoq feedback qoq-developer`                  | about that agent — any command, agent, or `qoq`        |
| `/qoq doctor`                                  | the whole project                                      |

Each flag belongs to the command in its row, and that command's reference owns
it. Three things hold across them. `--scan`, `--docs`, `--diagrams`, `--tool`,
`--source` and `--agy` are experimental, each with a `future.unstable_skill_*` twin in
`qoq.config` (`--agy`'s are `unstable_skill_agy_sheriff` and `…_review`, which
`execute` follows too, and `…_explore` and `…_architect` for `plan` and `replan`); the trackers need flag and twin both, and the flag alone is
refused. A twin is read only through `node <skill>/scripts/future-flags.mjs
--project <dir> <key>…`, one `<key>: on|off` line per key: it asks the
project's CLI for the config as every `qoq --check` resolves it, so a
commented-out key is off. Never grep the config for one — that is what reads a
comment as on. A `notice:` line means the CLI is too old: every twin is off;
print the notice once per run. `execute`'s security sweep and review run at every milestone, with no
switch. `--decisions auto` is only for the two callers that can't stop to ask:
`execute`'s milestone gate and `bump`. Neither `--tool` nor `--source` makes a
tracker authoritative — the plan directory is the state
([references/export.md](references/export.md)).
