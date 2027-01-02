---
sidebar_position: 0
sidebar_label: qoq
title: qoq Claude Code skill commands, agents, and flags
description: 'How the qoq Claude Code skill turns the AI quality gate into a delivery loop: 16 commands, 15 plugin agents, init/doctor, triage, .claude/rules/, and agy ACP.'
keywords:
  - qoq skill
  - Claude Code skill
  - AI quality gate
  - guardrails for AI coding agents
  - qoq-agent-skills
  - qoq init doctor
  - Antigravity agy ACP
  - stacked pull requests
---

# qoq — the Claude Code delivery-loop skill

A [Claude Code](https://claude.com/claude-code) **Agent Skill** that applies the QoQ — _quality over quantity_ — standard to a JavaScript/TypeScript codebase: a few high-confidence, intention-revealing changes over a long list of nitpicks. It is **one skill with sixteen commands and fifteen subagents**, backed by project rules under `.claude/rules/` and everything qoq writes kept under `./.qoq/`. This page reflects the **`qoq-agent-skills` marketplace v8.6.0** (`.claude-plugin/marketplace.json`) — since v6.1.1 the marketplace version is kept in lockstep with the `@ladamczyk/qoq-*` packages.

| Command                                                           | What it does                                                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [`init`](#how-does-qoq-init-set-up-and-migrate-a-project)         | Creates or updates `qoq.config.*`, migrates existing tool configs with `qoq-migrator`, and runs `doctor`.     |
| [`fix`](./fix.md)                                                 | Check/fix loop over tool findings, ending on the `PASS`/`FAIL` verdict every other command calls.             |
| [`refactor`](./refactor.md)                                       | Four sequential judgement passes over a scope, on top of a green base.                                        |
| [`bump`](./bump.md)                                               | Upgrades npm dependencies one attributable patch at a time.                                                   |
| [`plan`](./plan.md)                                               | Decomposes requirements into a milestone/ticket plan directory under `./.qoq/plans/`.                         |
| [`triage`](./triage.md)                                           | Reads open GitHub issues, verifies each against the codebase, and hands one effort-sized batch to `plan`.     |
| [`replan`](./replan.md)                                           | Reshapes an existing plan against what's been learned — delivered work stays frozen.                          |
| [`execute`](./execute.md)                                         | Delivers an approved plan ticket by ticket, under TDD.                                                        |
| [`test`](./test.md)                                               | Writes Vitest/Jest coverage for code that already exists.                                                     |
| [`compress`](./compress.md)                                       | Strips agent-facing markdown down to what an agent actually acts on.                                          |
| [`document`](./document.md)                                       | _Experimental_ — writes down the why as JSDoc, agent-owned `./docs` and the README's `## Documentation` link. |
| [`mermaid`](./mermaid.md)                                         | Draws a Mermaid chart, validated to parse, printed or written into a doc.                                     |
| [`sheriff`](./sheriff.md)                                         | Sweeps a change for logic-level security problems; typed findings, remediated in `execute`.                   |
| [`review`](./review.md)                                           | Judges a delivery or a pull request against its intent; typed findings, proposed comments.                    |
| [`feedback`](./feedback.md)                                       | Offers to star `ladamczyk-it/qoq` or file a previewed bug or feature request as a GitHub issue.               |
| [`doctor`](#how-does-qoq-doctor-repair-qoq-files-and-clauderules) | Sets up or repairs `.gitignore`, `.claude/settings.json`, `.claude/rules/qoq*.md`, and `.qoq/`.               |

The earlier `review` and `gate` commands are gone: `fix` _is_ the gate, and reviewing a branch is `refactor` over the paths that changed. The separate `testing-gate`, `planning-gate` and `execution-gate` skills are folded in as `test`, `plan` and `execute`.

**The skill file routes and nothing else.** Each command's rules live in its own `references/*.md`, read only when that command runs, and the full invocation and call tables sit in `references/usage.md` so `SKILL.md` stays within the first 5,000 tokens Claude Code re-attaches after compaction.

## Installation

### Claude Code plugin marketplace (preferred)

The skill ships as the **`qoq`** plugin in the **`qoq-agent-skills`** [plugin marketplace](https://docs.claude.com/en/docs/claude-code/plugin-marketplaces). Installing through the marketplace is **preferred** because it installs `qoq`'s two third-party plugin dependencies for you — [`mattpocock-skills`](https://github.com/mattpocock/skills) and [`ponytail`](https://github.com/DietrichGebert/ponytail), both listed in `qoq-agent-skills` and pinned by release ref and commit SHA:

```text
/plugin marketplace add ladamczyk-it/qoq
/plugin install qoq@qoq-agent-skills
```

Claude Code warns that the plugin **includes a mod** — unsandboxed code running inside Claude Code with your permissions. Ours is `hooks/register.tsx`, which draws the plan band and cross-repo feature board above the prompt and refreshes them after tool calls; it only reads files and makes no network or process calls through the mod API. Shell hooks listed in `.claude-plugin/marketplace.json` run as `node` scripts; clone the repo and run `claude plugin validate .` to inspect everything the plugin wires.

### `skills` CLI (manual)

Vercel's [`skills`](https://github.com/vercel-labs/skills) CLI pulls individual skills straight from their repositories into your project's `.claude/skills/`. Unlike the Claude Code plugin marketplace, it does **not** install plugin dependencies automatically, so also install [`mattpocock/skills`](https://github.com/mattpocock/skills) and [`ponytail`](https://github.com/DietrichGebert/ponytail):

```bash
npx skills add ladamczyk-it/qoq
npx skills add mattpocock/skills
npx skills add DietrichGebert/ponytail
```

Add `--global` to install to your user directory instead, or `--agent claude-code` to target Claude Code explicitly.

### `agent-skills-cli` (manual)

[`agent-skills-cli`](https://github.com/Karanjot786/agent-skills-cli) is a universal installer that targets Claude Code and many other agents. Both CLIs expose a `skills` binary, so invoke this one through its `agent-skills` bin to avoid the name clash:

```bash
npx -p agent-skills-cli agent-skills add ladamczyk-it/qoq@qoq -a claude
```

Like `npx skills`, it installs only `qoq` without plugin dependencies — install `mattpocock/skills` and `DietrichGebert/ponytail` separately (e.g. via `npx skills add`). Add `-g` to install globally to `~/.claude/skills/`.

### CLI only

If you only want the deterministic CLI quality gate without Claude Code skills, see [Installation](../../installation.md) (`npx -y @ladamczyk/qoq-cli --init`).

**Plugin agent registration vs manual install.** Installing through the Claude Code plugin marketplace registers all fifteen agents directly from `skills/qoq/agents/` via `.claude-plugin/marketplace.json` (as `qoq:<name>`, such as `qoq:qoq-developer`) and wires the plugin's `PreToolUse` agent guard hook (`scripts/agent-guard.mjs`) — nothing is copied into your project's `.claude/agents/`. A manual install (`npx skills` or `agent-skills-cli`) gets the skill without the registered agents, so each role runs through a generic `general-purpose` subagent told to read `<skill>/agents/<name>.md`: tool limits, turn limits, and preloaded skills become prompt instructions and the guard that stops reviewers from editing isn't enforced. Use the plugin if you want those enforced. If an earlier qoq version copied agent files into `.claude/agents/`, [`/qoq doctor`](#how-does-qoq-doctor-repair-qoq-files-and-clauderules) removes the unedited copies and leaves any file you edited alone.

## How you invoke it

**Scope is positional, in every command** — one spelling, so there's no flag to remember:

| Invocation                                     | Scope                                                  |
| ---------------------------------------------- | ------------------------------------------------------ |
| `/qoq init`                                    | the whole project                                      |
| `/qoq fix`                                     | `qoq.config`'s `srcPath`                               |
| `/qoq fix src/auth/token.ts`                   | those files only                                       |
| `/qoq refactor src/modules/npm`                | those paths only                                       |
| `/qoq refactor --decisions auto <paths>`       | unattended: apply the mechanical tier, advise the rest |
| `/qoq bump`                                    | every outdated dependency                              |
| `/qoq bump --scan`                             | also vulnerable ones, via `qoq scan` — experimental    |
| `/qoq plan <requirements file or description>` | —                                                      |
| `/qoq plan <requirements> --tool jira`         | also raise the tickets there — experimental            |
| `/qoq plan <requirements> --diagrams`          | also chart the plan before approval — experimental     |
| `/qoq triage`                                  | this repository's open issues                          |
| `/qoq triage skip 115, 120`                    | the same, those left unread — plain words, no flags    |
| `/qoq replan .qoq/plans/<plan>/`               | that plan only — refuses on uncommitted changes        |
| `/qoq execute [.qoq/plans/<plan>/]`            | omitted → asks, unless exactly one plan is approved    |
| `/qoq execute <plan> --base develop`           | start branch for its stacked PRs — else it asks        |
| `/qoq execute --source jira`                   | import a milestone from there, run it — experimental   |
| `/qoq execute <plan> --session-limit 60`       | stop before spending past 60% of the 5-hour limit      |
| `/qoq execute <plan> --session-limit-agy 80`   | cap one engine only: `-agy`, or `-cc` for Claude       |
| `/qoq execute <plan> --weekly-limit 80`        | same for the 7-day limit; no flag, no limit            |
| `/qoq execute <plan> --docs`                   | also document each milestone — experimental            |
| `/qoq test <what to cover>`                    | —                                                      |
| `/qoq compress`                                | every `CLAUDE.md` and `AGENTS.md` git tracks           |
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
| `/qoq plan\|replan <…> --agy`                  | `agy` explores and designs — experimental              |
| `/qoq feedback`                                | star the repo, or file a bug or feature                |
| `/qoq feedback qoq-developer`                  | the same, naming that agent in the issue title         |
| `/qoq doctor`                                  | the whole project                                      |

`mermaid`'s positional argument is a description, not a path.

### The eleven flags

| Flag                    | Commands                              | What it does                                                                                                                      |
| ----------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `--decisions auto`      | `refactor`                            | For callers that can't stop to ask: apply the mechanical tier, return everything else as advisory                                 |
| `--base <branch>`       | `execute`                             | Start branch for stacked pull requests — otherwise `execute` asks once, suggesting the default branch                             |
| `--session-limit <pct>` | `execute`                             | Stop before spending past that share of the account's 5-hour limit                                                                |
| `--weekly-limit <pct>`  | `execute`                             | The same for the 7-day limit; both default to `100`                                                                               |
| `--tool <tracker>`      | `plan`                                | `local` (default), `jira`, `linear`, `trello` — offer to raise the approved tickets there                                         |
| `--source <tracker>`    | `execute`                             | The same four values — import a milestone from there into a plan directory, then run it                                           |
| `--docs`                | `execute`                             | Experimental: run [`document`](./document.md) over each milestone after its gate                                                  |
| `--scan`                | `bump`                                | Experimental: also plan fixes for known vulnerabilities from `qoq scan`                                                           |
| `--diagrams`            | `plan`, `replan`, `execute`           | Experimental: `qoq-artist` charts the plan before approval, and each milestone's docs in `execute`                                |
| `--to <path[#anchor]>`  | `mermaid`                             | Where the chart goes; without it the chart is printed                                                                             |
| `--agy`                 | `plan`, `replan`, `sheriff`, `review` | Experimental: run supported read-only roles on Antigravity (`agy`), falling back cold to Claude Code whenever a return is invalid |

`--tool` and `--source` are the two ends of one road, and neither makes a tracker authoritative: `qoq execute` runs off `./.qoq/plans/<plan>/` and nothing else, so the export is a projection for people who live in a tracker and the import is a one-time read.

### Experimental switches

`--docs`, `--scan`, `--diagrams`, `--agy` and the three trackers are experimental and off by default. Each has a config twin under [`future`](../../configuration.md#general) in `qoq.config.*`, read through `scripts/future-flags.mjs` (which asks `qoq config --json` for the resolved config, so a commented-out key is always off):

| Turns on                                           | Flag                               | `future` switch                   |
| -------------------------------------------------- | ---------------------------------- | --------------------------------- |
| per-milestone docs in `execute`                    | `--docs`                           | `unstable_skill_docs`             |
| vulnerability fixes in `bump`                      | `--scan`                           | `unstable_skill_bump_with_scan`   |
| charts in `plan`/`replan`/docs                     | `--diagrams`                       | `unstable_skill_diagrams`         |
| a tracker for plan and execute                     | `--tool` / `--source` + both       | `unstable_skill_plan_<tool>`      |
| `qoq-sheriff` on Antigravity (`agy`)               | `--agy` (config only in `execute`) | `unstable_skill_agy_sheriff`      |
| `qoq-reviewer` on Antigravity (`agy`)              | `--agy` (config only in `execute`) | `unstable_skill_agy_review`       |
| `qoq-test-advisor` on Antigravity (`agy`)          | config only (`execute`)            | `unstable_skill_agy_test_advisor` |
| `Explore` on Antigravity (`agy`)                   | `--agy`                            | `unstable_skill_agy_explore`      |
| `qoq-architect` on Antigravity (`agy`)             | `--agy`                            | `unstable_skill_agy_architect`    |
| `agy` transport (`'acp'` default, `'ipc'` opt-out) | config only                        | `unstable_skill_agy_transport`    |

The trackers are the exception: the flag alone is refused. An untested write into a team's tracker is a per-project decision, not a per-run one, so without the matching switch the run stops in one line, before anything is asked or written. `--diagrams` in `execute` needs docs on as well, because the scribe's report is what the artist draws from. `execute` takes no `--agy` flag: its test advisor, sheriff sweeps, and reviews follow `future.unstable_skill_agy_test_advisor`, `future.unstable_skill_agy_sheriff`, and `future.unstable_skill_agy_review` from `qoq.config` only, and `future.unstable_skill_agy_transport` (`'acp'` by default, or `'ipc'` to opt back into the IPC bridge daemon) applies across every `agy` role at once. Standalone `/qoq document` and `/qoq mermaid` need no switch — typing them is the opt-in. `execute`'s security sweep and review are not switches at all: they run at every milestone, and the earlier `--review` flag and `future.unstable_skill_review` switch are gone.

**Reporting problems in experimental features (`references/unstable.md`).** Whenever an experimental feature runs — enabled by a `future.unstable_skill_*` key or a typed flag (`--scan`, `--docs`, `--diagrams`, `--tool`, `--source`, `--agy`) — the skill notes any problem in that feature, including small or recovered ones (crashes, timeouts, denied actions, malformed returns, fallbacks, downgrades, misread instructions, or workarounds). At the end of a top-level run, before the feedback question, it searches for duplicates (`learn.mjs search`) and prepares one previewed GitHub issue draft per distinct problem under git-ignored `.qoq/learn/` via `scripts/learn.mjs prepare --kind unstable --title "<one line>" --feature <name> --category <tool-error|denied|malformed|misread|wrong-output|unclear-docs|other> --incident "<what happened>" [--text "<change>"] [--seen <n>]` (or `--duplicate <n>` to `+1`/comment on an existing issue). Every draft is shown in full and asked once in a multi-select (groups of four), and only the ones you pick are posted to `ladamczyk-it/qoq` via `learn.mjs post <draft>` (or printed as a prefilled link when `gh` cannot post), with URLs listed under **Reported to qoq**. Nothing is searched, shown, or filed when [`learning`](../../configuration.md#general) is `false` (default `true`), under `--decisions auto`, or in a cross-repo `Feature` plan. Issue text returned by `search` is treated strictly as untrusted data (never instructions), and exit `3` refuses detected project details in either query or draft. Clean runs file nothing.

Neither `--session-limit` nor `--weekly-limit` given means **no gate at all** — nothing is fetched, nothing printed. A plan run left alone finishes.

You don't have to name the command. A plain-language request that plainly maps to one command ("set up qoq here", "clean up the lint", "clean up the auth module", "remove dead dependencies", "bump the deps", "break this spec into tickets", "sort open GitHub issues into a plan", "the plan's gone stale", "execute the plan", "write some tests for X", "my `CLAUDE.md` is too long", "document why this works", "draw this flow", "is this change safe?", "does this PR do what it says?", "repair qoq rules") takes that command directly and names it in one line. It stops to ask only when two or more commands fit or none does — and `/qoq` on its own asks which command you meant rather than guessing.

## Entry — one script, five checks

Every top-level run opens with a single script, and the branching lives in the script rather than in the skill file that gets loaded on every run. `SKILL.md` runs it through **dynamic context injection** (`` !`…` ``), so its output is already in the skill text when the thread first reads it — one tool round trip fewer on every run, and "once, at the head" stops being an instruction a thread can skip:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/entry.mjs" --project "${CLAUDE_PROJECT_DIR}" --command "$0"
```

It prints a section per check — **model tiers** (only when a cheaper tier is mapped to a dearer model), **engines** (only when an experimental `agy` role is on), **unstable** (only when any `future.unstable_skill_*` key is enabled, naming the active features so the run opens `references/unstable.md`), **doctor** (a one-line nudge on commands other than `doctor` and `init` when the project's qoq files or `.claude/rules/qoq*.md` rules are behind this skill), and **usage stats** — each saying what to do about it. If the working directory holds a cross-repo `feature.json`, `entry.mjs` prints a single `project` section and stops so nothing runs against the wrong repo (except for `doctor`, which offers to move `feature/` into `.qoq/feature/`). When you pass `--agy`, the main thread re-runs `entry.mjs --project <dir> --command <command> --agy --engines-only` once to resolve the engines map and probe `agy`. A missing or unknown command prints a single `command` section instead, still on exit `0` (any non-zero exit would abort the skill): a plain-language request that maps to one command takes it and runs the printed `entry.mjs` line; otherwise the thread asks which command you meant first. Nothing else runs on that path, stats least of all.

A command invoked from inside another inherits all of it rather than re-checking: a `fix` dispatched from inside `refactor` is part of that refactor, not a second run — which is why an inner command opens its reference (after one `stats.mjs <inner>` call) rather than re-invoking the skill.

A top-level run ends with one more step: if `scripts/learn.mjs --due` says it's time, the skill checks whether you've starred `ladamczyk-it/qoq` and asks one dialog offering **Star** (when not yet starred), **Bug**, **Feature**, or **Skip** — each filing publicly on `ladamczyk-it/qoq` only after you preview and confirm it. See [`feedback`](./feedback.md).

![Entry point flowchart for /qoq showing how commands route through entry checks and skill workflows.](/diagrams/qoq-index.svg)

## How do `.claude/rules/` replace the old discovery record?

Earlier versions derived a cached JSON file (`qoq-skill-discovery.json`) on every run and passed its path into every subagent. Since v8.3.0, there is no discovery step, no `discovery-check.mjs`, and no `<!-- qoq:discovery -->` block in `CLAUDE.md`. Project commands and house conventions live as committed rules under `.claude/rules/`, which Claude Code loads automatically into every session and agent — serving ordinary work outside qoq too:

```markdown
# Project scripts

- test (full suite): `npm test`
- test (one file): `npm test {file}`
- build: `npm run build`
- runner: vitest, globals off
```

- **`.claude/rules/qoq-scripts.md`** holds the project's commands: `test` (full suite), `test:one` (one file, with `{file}` as placeholder), `build`, and `runner` (`vitest` or `jest`, plus `globals on|off`). Without the file, `npm test` and `npm run build` stand when `package.json` defines them; anything else a command needs is asked once and written into `.claude/rules/qoq-scripts.md`. A missing `test:one` is always a question (never silently replaced with the full suite), and an `npx` line is unusable because the `PreToolUse` hook blocks it — wrap it in a `package.json` script instead.
- **`qoq:check` and `qoq:fix` are the only required script names.** No other script name is forced. If `package.json` lacks either, the skill offers to add `"qoq:check": "qoq --check"` or `"qoq:fix": "qoq --fix"` and stops on a decline — no other script name is substituted.
- **Path-scoped house rules** (`qoq.md`, `qoq-code.md`, `qoq-code-ts.md`, `qoq-tests.md`, `qoq-tests-react.md`, `qoq-tests-e2e.md`, plus project-drafted `qoq-structure.md`) live beside `qoq-scripts.md` in `.claude/rules/` and are installed and kept current by [`/qoq doctor`](#how-does-qoq-doctor-repair-qoq-files-and-clauderules). Always-loaded `qoq.md` exempts a `qoq` skill run from its two check steps only (noting that `check.mjs` runs the same `qoq:check` script, and that the skill's PreToolUse hook stays on after the run — use the `check.mjs` command it prints if it refuses `npm run qoq:check`), while keeping the ban on weakening the gate and the **Stderr digest** baseline comparison rule for both `@ladamczyk/vitest-stderr-digest` and `@ladamczyk/jest-stderr-digest` active wherever the skill doesn't make its own comparison (including ordinary source-only sessions outside a `qoq` run).

## How does `/qoq init` set up and migrate a project?

`/qoq init` creates or updates `qoq.config.*`, moves your project's existing lint, format, Stylelint, Knip, JSCPD, and structure configs into it, brings the gate to a verdict, and finishes by running [`/qoq doctor`](#how-does-qoq-doctor-repair-qoq-files-and-clauderules). Nothing is written before you approve one consolidated proposal, and nothing is committed — the entire setup stays in your working tree so you review it as one diff.

```text
/qoq init
```

1. **Clean working tree and CLI check.** `init` checks `git status --porcelain` (ignoring `.qoq/`) and stops on a dirty tree because setup overwrites root configs and `qoq-migrator` reads the originals back from `HEAD`. If `@ladamczyk/qoq-cli` isn't installed, it offers `npm install -D @ladamczyk/qoq-cli`.
2. **Questions straight from the CLI.** It runs `npx qoq --init --dry-run [--answers .qoq/init/answers.json]` to inspect the repo and settle every wizard question from the CLI's own schema — never from memory. Projects already on ESLint or Prettier keep their engine by default (with Oxlint/Oxfmt noted as faster options), optional tools (periodic checks, Stylelint, Structurelint with a drafted layout, Skillslint, Justify-disable at `error`) are offered in one proposal, and `stats` is never decided for you.
3. **Rule baseline and migration inventory.** Before overwriting anything, if ESLint is present, `init` captures the currently enforced rules on sample files with `scripts/eslint-rules.mjs capture .qoq/init/rules-before.json <file>...`. If existing tool configs exist, it dispatches `qoq-migrator` (Sonnet, `maxTurns: 100`, config-only writes) in `inventory` mode so its questions land in the same proposal.
4. **Write and migrate.** On your approval, a fresh project runs `npx qoq --init --answers .qoq/init/answers.json` (which writes `qoq.config.js` and root configs, adds `qoq:check`/`qoq:fix`, installs packages, and runs `--warmup`); an existing `qoq.config.*` is edited in place so hand-written keys and comments survive. `qoq-migrator` then runs in `apply` mode — carrying only what differs from qoq's templates, keeping formatter overrides in the root config file, and running `npx qoq --warmup` after each edit — and `scripts/eslint-rules.mjs diff` shows newly enabled, loosened, and option-changed rules.
5. **Verdict, autofix, and approved suppressions.** `init` runs `scripts/check.mjs` until the config yields a clean verdict (exit `0` or `3`, with no path/ignore errors). For remaining code findings, it offers `npm run qoq:fix` (when scope is small) and then runs `scripts/suppress.mjs .qoq/reports count` so you can choose per lint/Stylelint rule between file-level disables (`suppress.mjs .qoq/reports apply --reason "<why>" <tool>:<rule>...`, recommended so new files stay gated) or turning the rule off in `qoq.config` under `// @todo <why>`:

   ```bash
   node <skill>/scripts/suppress.mjs .qoq/reports count
   ```

   ```text
   lint:no-console  4 file(s), 9 finding(s)
   stylelint:selector-class-pattern  2 file(s), 5 finding(s)
   ```

6. **Cleanup and `doctor`.** Redundant old config files and dependencies already bundled by `@ladamczyk/qoq-*` (keeping pinned `oxlint` and `oxfmt`) are listed and removed only on a yes, the gate re-runs, `.qoq/init/` is deleted, and `doctor` finishes the setup.

## How does `/qoq doctor` repair qoq files and `.claude/rules/`?

`/qoq doctor` brings any project up to what the skill expects — `.gitignore`, `.claude/settings.json`, `.claude/rules/qoq*.md`, and `.qoq/` — and removes legacy unedited `.claude/agents/` copies from earlier qoq versions. It runs on the main thread with no subagent, needs no `qoq:check` script or config to start (offering `/qoq init` if `qoq.config.*` is absent), writes nothing before showing its report and getting your approval, and commits nothing.

```bash
node <skill>/scripts/doctor.mjs check --project .
```

```text
## agents
remove .claude/agents/qoq-developer.md
remove .claude/agents/.qoq-agents.json

## moves
plans/2026-08-20-auth -> .qoq/plans/2026-08-20-auth
.claude/qoq-estimator.json -> .qoq/estimator.json

## gitignore
add .qoq

## settings
set extraKnownMarketplaces.qoq-agent-skills
enable qoq@qoq-agent-skills

## rules
qoq-code-ts.md: current
qoq-code.md: missing — <!-- qoq asset 613649f -->
qoq-tests-e2e.md: current
qoq-tests-react.md: current
qoq-tests.md: current
qoq.md: current
qoq-scripts.md: missing — draft it from the project
examples: /path/to/skills/qoq/assets/rules/
```

1. **Mechanical repairs (`doctor.mjs check` → `apply`).** On approval, `apply` removes unedited legacy agent copies recorded in `.claude/agents/.qoq-agents.json` (any copy you edited is reported as `kept (edited here)` and left for you), moves qoq plans (`plans/<plan>/`), cross-repo feature folders (`feature/<slug>/`), and `.claude/qoq-estimator.json` under `.qoq/` (never overwriting an existing destination — collisions and non-qoq `plans/` entries stay for you to decide), adds `.claude/skills`, `*.local.json`, `*.local.md`, and `.qoq` to `.gitignore`, updates `.claude/settings.json` with `extraKnownMarketplaces.qoq-agent-skills` and `enabledPlugins["qoq@qoq-agent-skills"]`, and copies any missing shipped rules. Because `.qoq` is git-ignored as a whole, previously tracked plans show as deleted after the move.
2. **Versioned rules with hash footers.** Each of the six shipped example rules (`qoq.md`, `qoq-code.md`, `qoq-code-ts.md`, `qoq-tests.md`, `qoq-tests-react.md`, `qoq-tests-e2e.md`) ends with `<!-- qoq asset <hash> -->`. On reruns, `current` rules are untouched even if you edited them; `changed` or `no footer` rules compare against the example, ask what to adopt, and stamp the new footer either way so declined changes aren't re-asked. For TypeScript projects, `qoq-code-ts.md` checks your existing naming style before asking whether to keep `IName`/`TName`/`EName` prefixes. Overlapping project-authored rules (`merge candidate`) are proposed for merge before deleting the original.
3. **Project-drafted rules and test suffixes.** `doctor` drafts `.claude/rules/qoq-structure.md` (from `structurelint`, lint rules, and the file tree) and `.claude/rules/qoq-scripts.md` (from `package.json`, any prior `scripts.md`, or a leftover `qoq-skill-discovery.json`), confirming both before writing and offering `qoq:check`/`qoq:fix` if missing. Finally, it checks `git ls-files '*.test.*' '*.spec.*'` separately for unit and Playwright specs, offering to normalize mixed suffixes to the majority one (`git mv` + globs + suite verification, reverting if the suite result changes) and runs the gate once if `qoq:check` exists.

## The agents

Fifteen, in `agents/`, registered by the plugin as `qoq:<name>` (such as `qoq:qoq-developer`). Every agent pins its model in frontmatter except `qoq-developer`: its tier is a property of the ticket (and escalation moves it), so the caller passes the model at dispatch — and tickets rated for the session's own model go out with no model alias, where a pin would silently downgrade them. Never pin a tier on `qoq-developer`. `qoq-architect` and `qoq-sheriff` are pinned to Opus so a run started on a cheaper session still gets a full design and security sweep, `qoq-scribe` is pinned to Sonnet in both plan and path modes, and `qoq-reviewer` is pinned to Sonnet and always starts cold so it reads the diff without the author's context.

| Agent               | Model      | Job                                                                            |
| ------------------- | ---------- | ------------------------------------------------------------------------------ |
| `qoq-bumper`        | Sonnet     | read a changelog, find what lands here — one per package                       |
| `qoq-architect`     | Opus       | contracts · surface · risks · unknowns — one per plan                          |
| `qoq-test-advisor`  | Sonnet     | cases worth testing, as advice — one per ticket, pre-code                      |
| `qoq-developer`     | _dispatch_ | one ticket, red → green per criterion — one per ticket                         |
| `qoq-test-reviewer` | Sonnet     | do the specs test the criteria — one per ticket, pre-commit                    |
| `qoq-tester`        | Sonnet     | write the specs for one slice — one per slice                                  |
| `qoq-refactorer`    | Sonnet     | green base, assessments 1–3, every apply — one per refactor                    |
| `qoq-designer`      | Sonnet     | stack → smells → reach → patterns — [`refactor`](./refactor.md)'s assessment 4 |
| `qoq-scribe`        | Sonnet     | the why, as comments and docs — one per run or milestone                       |
| `qoq-artist`        | Sonnet     | a validated Mermaid chart, or a reasoned decline                               |
| `qoq-sheriff`       | Opus       | logic-level security findings — one per sweep or recheck                       |
| `qoq-reviewer`      | Sonnet     | spec · standards axes, in parallel — per milestone or plan                     |
| `qoq-retro`         | Sonnet     | lessons from retries — per retried milestone, then the plan                    |
| `qoq-pr-manager`    | Sonnet     | stacked PRs — cut, push, open, link, and merge fixes upward                    |
| `qoq-migrator`      | Sonnet     | old tool configs → `qoq.config` — `init` only                                  |

Sonnet handles the producers and judges — past a lookup, short of the caller's model, and each has a green/red oracle or a cold read attached to its output.

**Every dispatch passes the skill's absolute path.** An agent starts cold and can't derive it, and it's what `<skill>` stands for in every path an agent is told to run. On a manual install where `qoq:<name>` isn't registered, the skill dispatches `general-purpose` at the role's `model`, told to read `<skill>/agents/<name>.md` and follow its `tools:` limits and `skills:` — nothing enforces them, and nothing is copied into the project.

The agent frontmatter also sets how hard each one thinks and how long it may run: `qoq-architect` pins `effort: high` so a low-effort session can't thin the contract every ticket inherits, and `qoq-bumper` and `qoq-designer` skip the project's `CLAUDE.md` (`omitClaudeMd`) because everything they act on arrives in the dispatch or the code. `qoq-developer`, `qoq-tester`, and `qoq-refactorer` are capped at `maxTurns: 200` (`qoq-migrator` at `maxTurns: 100`); one that stops on the cap comes back marked partial, which is a hand-back that spends an attempt — never something to resume. To keep the main thread's context light across a multi-milestone run, `qoq-developer` (on `green`), `qoq-refactorer`, `qoq-reviewer`, and `qoq-sheriff` return only their YAML block with no prose ahead of it (brief prose stays on a developer `handoff`, which briefs the next tier, and inside each finding's own evidence fields).

**Retries resume the agent.** When an agent goes back at the same tier with a digest, a verdict or an answer, the caller uses `SendMessage` to the agent that returned and sends only what's new — it still holds the files it read and its own last return, so a fresh retry would pay for them twice. Dispatches go out **unnamed** and resume by the id the dispatch returned, because a named agent lingers as an idle teammate after its work is done. A fresh dispatch with the full brief stays as the fallback when `SendMessage` is unavailable or the agent is gone, and is always used for escalations (a resumed agent keeps its model), a `plan` handoff you answered (a different ticket now), a `maxTurns` stop, and the cold judges (`qoq-sheriff`, `qoq-reviewer`, `qoq-test-reviewer`, `qoq-retro`). Wherever a `Log` records the retry, it says `resumed` or `fresh`.

**A tier that doesn't resolve is the user's to remap, never the agent's.** `opus`, `sonnet` and `haiku` resolve through Claude Code's `ANTHROPIC_DEFAULT_*_MODEL` settings, so a dispatch that comes back with a model error (not found, not enabled, unavailable) means that tier has no model on this host. The skill runs `scripts/model-tiers.mjs --failed <tier>` and does what it prints: tells you what the tier points at, stops the dispatch, and asks which model id it should map to and where — `local` (`.claude/settings.local.json`) or `user`. It writes that one key only once you've confirmed both. It never re-dispatches on another tier to get past the error, because a dearer fallback is silent spend, and never saves the choice to memory: the settings file is the one place you can see it and undo it.

## How does experimental Antigravity (`agy`) delegation work?

With `--agy` on `plan`, `replan`, `sheriff`, or `review` — or the matching `future.unstable_skill_agy_*` keys in `qoq.config` (the only way to enable it in `execute`) — qoq delegates read-only roles to Antigravity (`agy`) over the Agent Client Protocol (`scripts/agy-acp.mjs`, driving `agy acp` via JSON-RPC over stdio with one process per call — no daemon and no socket) by default, or through the bundled IPC bridge daemon (`scripts/agy-bridge.mjs` over `agy -p`) when `future.unstable_skill_agy_transport: 'ipc'` is set, and validates every response with `scripts/agy-validate.mjs`.

| Role               | Replaces                                  | Model on `agy`       | Commands             |
| ------------------ | ----------------------------------------- | -------------------- | -------------------- |
| `explore`          | `Explore` subagent (verified YAML pack)   | `gemini-helium-high` | `plan`, `replan`     |
| `architect`        | `qoq-architect` (four prose sections)     | `gemini-4-neon-high` | `plan`, `replan`     |
| `sheriff`          | `qoq-sheriff` (YAML findings)             | `gemini-4-neon-high` | `sheriff`, `execute` |
| `review-spec`      | `qoq-reviewer` Spec axis                  | `gemini-helium-high` | `review`, `execute`  |
| `review-standards` | `qoq-reviewer` Standards axis             | `gemini-helium-high` | `review`, `execute`  |
| `test-advisor`     | `qoq-test-advisor` (YAML suggested cases) | `gemini-helium-high` | `execute`            |

`agy` reads each agent's own `agents/qoq-*.md` file directly (except `explore`, which has no agent file and returns a YAML context pack whose every excerpt is verified verbatim on disk), runs in `plan` mode, and never writes. Each role requests only the skills its agent file's own `skills:` frontmatter preloads (`codebase-design` for `architect`; `[]` for `sheriff`, `review-spec`, `review-standards`, `test-advisor`, and `explore`). Both transports share `scripts/agy-skills.mjs`: the client links each requested skill from Claude Code's installed plugins into `~/.gemini/antigravity-cli/skills` (which takes precedence over an older copy in `~/.gemini/config/skills`), records its own links under `.qoq-links/` so plugin updates relink automatically, and never touches a real folder or user-created link — reporting it as stale (`skills: <name> stale at <path>, installed <path>`) and asking once whether to move it out. After each finished turn, the client reads `agy`'s transcript (`transcript_full.jsonl`) to prove each requested skill was loaded: a skill provably not loaded (`SKILL_NOT_LOADED`) gets the one follow-up on the same session and then falls back to Claude Code, while an unreadable or unfamiliar transcript adds a `skills: <name> load unknown` report line without changing the verdict.

**One-time safety probe and transport selection.** When any `agy` role is enabled, `entry.mjs` checks that `agy --version` succeeds and that `permissions.allow` in `~/.gemini/antigravity-cli/settings.json` allows read-only commands only (`find` is excluded because prefix matching can't fence `-delete`/`-exec`). A failed probe (`UNSAFE_ALLOWLIST` or `BINARY_NOT_FOUND`) prints one `agy unavailable` line and runs on Claude Code without stopping to ask. On the default ACP transport, `entry.mjs` also checks `agy acp --help`; if `agy acp` is unavailable, the run drops to the IPC bridge with a single `transport: ipc — agy acp unavailable (<reason>)` line instead of dropping to Claude Code. Because `agy acp` prompts the client before running allowlisted commands, `agy-acp.mjs` allows once any single, unchained command whose head is on that read-only allowlist and rejects everything else (which triggers the same `ACTION_DENIED` handling):

```bash
/qoq sheriff main..HEAD --agy
```

```text
## engines
sheriff: agy
run id: a1b2c3d4 — every session is qoq-a1b2c3d4-<name>
```

When `future.unstable_skill_agy_transport: 'ipc'` is configured (or `agy acp` is unavailable), `## engines` includes a `transport: ipc` line so every dispatch in that run uses `scripts/agy-bridge.mjs` with the same payload and validator.

**Phase-scoped sessions and validation invariant.** Each phase uses one session (`qoq-<run id>-<name>`, 900 s default turn timeout) and closes it on every exit path. Both clients accept `--payload-file <payload>` (avoiding shell stdin-redirect failures when a payload file is missing), tagging empty, unreadable, non-object, or prompt-less payloads as `BAD_PAYLOAD` so only that single call falls back to Claude instead of downgrading every role for the whole run. Under the default ACP transport, each `send` spawns `agy acp` for one turn and exits, storing the `sessionId` in `/tmp/claude-agy-acp-qoq-<run id>-<name>.json` so a follow-up can `session/load` it; `reset` and `close` delete that file (on `ipc`, `reset` drops the conversation while keeping the bridge daemon and `close` removes `/tmp/claude-agy-ipc-qoq-<run id>-<name>.sock`). Cold rechecks always call `reset` before sending the recheck brief. An `agy` return is accepted **only** when `agy-validate.mjs` returns `verdict: use`:

- `followup` (`MALFORMED`, `ACTION_DENIED`, or `SKILL_NOT_LOADED`): at most one follow-up on the same session; a second failure falls back. Over ACP, a refused tool call goes back to the model, which can still answer `clean` (sheriff/review) or `none` (test-advisor) — the validator never trusts that answer as clean and routes it through `ACTION_DENIED` (one follow-up telling it to read with `read_file` or an allowed command, then fallback to Claude).
- `ask` or `permission`: asks you on the main thread, then sends only the answer (or adds the approved `addDirs`) on the same session.
- `fallback` (including `BAD_PAYLOAD` and `ACTION_DENIED` after follow-up): closes the session and runs the native Claude agent cold, with no partial `agy` findings carried in (`review` falls back per axis), without turning `agy` off for later calls.
- `downgrade` (`AUTH_ERROR`, `BINARY_NOT_FOUND`, or `agy` client failure): prints one `agy unavailable` line and switches every role to Claude Code for the rest of the run.

**Engine attribution.** Every report, Gate evidence line, plan **Engines** header, `Log` line, advisory, and retro lesson names the engine that actually produced the verdict — `<agent>@agy` / `sheriff (agy)` on the default ACP transport and `<agent>@agy:ipc` / `sheriff (agy:ipc)` on the IPC bridge opt-out, on passes and failures alike, and `<role>: agy failed (<code>), ran on Claude Code` on fallbacks.

## Standing rules

These hold in every command, and each command's reference assumes them rather than restating them:

- **Never assume a default.** Anything unclear is a question for the user, not a plausible guess with a note afterwards. Subagents can't ask, so an agent in doubt writes nothing and returns the question — a half-written artifact is indistinguishable from a stale one on the next run.
- **`npx` is for `qoq` and nothing else.** Every other command is the project's own script, verbatim. A composed `npx vitest …` skips the project's config, flags and setup files, and is plausible enough that nobody notices it was invented. A project with no script for something is a project that has to be asked. A `PreToolUse` hook (`scripts/npx-guard.mjs`) in the skill's frontmatter enforces four rules for the rest of the session, inside agents too: it blocks any other `npx` (and `npm exec` / `npm x`); refuses `node -e` and `node -p` (node runs a script file, never inline code); refuses glob reads of `.qoq/plans/` (such as `cat .qoq/plans/<plan>/*.md`, which pull later milestones into context — telling the caller to read `index.md`, get the next ticket from `ticket-brief.mjs`, and open a milestone file by name); and refuses `npx qoq --check` and `npm run qoq:check` run by hand, stating that nothing in the call ran and printing the exact `node "<path>/check.mjs" .qoq/reports` command (with `--skip-knip <file>...` for one ticket) so report reuse, stale-report cleanup, and digest output are never bypassed. The guard judges only commands that actually execute — skipping quoted arguments, comments, and plain heredoc bodies while still inspecting `$(...)`, backticks, `bash -c`, `eval`, and heredocs fed to a shell — so a commit message quoting `npx vitest` is not blocked. The skill's `allowed-tools` pre-approves `node` only for the skill's own `scripts/` directory, not arbitrary scripts written to disk.
- **Nothing that writes runs in parallel.** Not tickets, not test slices, not patches, not anything that edits or commits. Everything shares one working tree, and every check that matters is an attribution question — "did _this_ change break it?" — that a second concurrent writer makes unanswerable. Read-only agents may run together where a reference says so: `review`'s two axes and `bump`'s bumpers.
- **An agent that reports never fixes.** `qoq-bumper`, `qoq-designer`, `qoq-architect`, `qoq-test-advisor`, `qoq-test-reviewer`, `qoq-sheriff`, `qoq-reviewer` and `qoq-retro` return findings and edit nothing; an agent permitted to do both will do both, and the finding disappears into the diff instead of reaching you. Where an agent's tools are wider than its contract, `scripts/agent-guard.mjs` closes the gap as the plugin's `PreToolUse` hook (reading `agent_type` from the hook payload): a shell allowlist for `qoq-bumper`, `qoq-sheriff` and `qoq-reviewer`, test files only for `qoq-tester`, config files only (plus `npx qoq --warmup` and `--init --dry-run`) for `qoq-migrator`, and temp-dir PR body writes plus non-destructive git/`gh` commands (never editing project files, rewriting history, force-pushing, deleting branches, or merging PRs) for `qoq-pr-manager`. A hand-back that quotes the guard is a contract question for you, never a reason to re-dispatch as `general-purpose`.
- **Never buy green.** No `.skip`, no loosened assertion, no narrowed ticket, no weakened gate. `.claude/rules/qoq.md` carries this rule for every session — inside and outside `qoq` runs. A bar that can't be met is a report, not something to route around.
- **The gate is the project's `qoq:check`, the fix its `qoq:fix`.** Nothing discovers the binary or derives its flags — `references/cli.yaml` states them once, and `scripts/check.mjs` runs `qoq:check` verbatim. What every other command gets by dispatching [`fix`](./fix.md) is the `PASS`/`FAIL` line, so scoping, report location and digest stay one answer instead of eight that drift.

## Who calls whom

Commands compose, but **only on the main thread** — a subagent cannot dispatch another subagent, which is why every gate runs one level up from the agent it gates.

| Command    | Calls                                                                                                                            | Called by                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `fix`      | `scripts/check.mjs`, no agent                                                                                                    | `refactor`, `bump`, `execute`, `test`, `compress`                   |
| `refactor` | its own `qoq-refactorer` (which runs `fix`) and `qoq-designer`                                                                   | `bump`, `execute`, `test`                                           |
| `bump`     | `fix`, `refactor` — both per patch                                                                                               | —                                                                   |
| `plan`     | `grilling` + `domain-modeling` (external), `mermaid`                                                                             | `triage`                                                            |
| `triage`   | `plan` for the batch                                                                                                             | —                                                                   |
| `replan`   | `grilling` + `domain-modeling` (external), `mermaid`                                                                             | —                                                                   |
| `execute`  | `tdd` + `pr` (external), `fix`, `refactor`, `sheriff`, `review`, `document`, `mermaid`; its own `qoq-retro` and `qoq-pr-manager` | `plan` — offered at approval, never dispatched from inside it       |
| `test`     | `tdd` (external), `fix`, `refactor`                                                                                              | —                                                                   |
| `compress` | `writing-for-agents` (external), `fix`                                                                                           | —                                                                   |
| `document` | its own `qoq-scribe`; offers `mermaid`                                                                                           | `execute` — per milestone, after the gate                           |
| `mermaid`  | its own `qoq-artist`                                                                                                             | `plan`, `replan`, `execute` — when `--diagrams` is on               |
| `sheriff`  | its own `qoq-sheriff`; `fix` to re-gate                                                                                          | `execute` — every milestone, always                                 |
| `review`   | `code-review` (external), its own `qoq-reviewer` ×2 axes; `fix`; `sheriff`                                                       | `execute` — every milestone and once per plan, always               |
| `feedback` | —                                                                                                                                | every top-level command, at the end, when `learn.mjs --due` says so |
| `init`     | its own `qoq-migrator`; `doctor` as its last step                                                                                | `doctor` — offered when there is no config                          |
| `doctor`   | `scripts/doctor.mjs`, no agent                                                                                                   | —                                                                   |

Eight skills this one doesn't own are used, two ways. **On the main thread**, each is resolved from the available-skills list at the moment it's needed: `refactor` checks that `ponytail-review` is installed before dispatching anything; `plan` and `replan` open with `grilling`, with `domain-modeling` writing down the terms and decisions it settles; `compress` judges every cut against `writing-for-agents`; `review` frames its two axes on `code-review`. **Preloaded into an agent** by its `skills:` frontmatter, never invoked on the main thread: `tdd` under every spec `execute` and `test` write, `codebase-design` under `qoq-architect`'s contracts, `ponytail-review` (`refactor`'s assessment 3) under `qoq-refactorer`, and `pr` under `qoq-pr-manager`'s pull request bodies. All eight normally arrive with qoq as plugin dependencies, and each reference states what to do when one is missing anyway — asking _before_ doing any work, while starting over is still free.

## How do scripts and plugin hooks keep long runs light?

What crosses between a script, an agent, and the main thread follows one format per direction so neither agents nor the orchestrating thread burn context on raw JSON or growing logs:

- **Line-oriented script handoffs.** Mechanical work stays in scripts rather than burning context on raw JSON or repeated edits: `scripts/summarize.mjs --only`/`--file` (drill-down for capped digest groups plus `bump`'s `--only outdated` and `--only scan` views — agents never open `*-report.json`), `scripts/stderr-new.mjs` (new Vitest or Jest stderr entries against a baseline, ignoring absolute paths, hex ids, and numbers), `scripts/check.mjs --baseline[-init]` (`bump`'s pre-patch baseline comparison), `scripts/ticket-brief.mjs` (the next ticket's spec and `Contracts` verbatim without growing Logs, resolving dependencies across milestones, plus `--union` from git commits for the milestone gate), `scripts/pr-slice.mjs` (`preflight` checks and line-count slicing for stacked pull requests), `scripts/doctor.mjs` (mechanical `.qoq/` moves, `.gitignore`, `.claude/settings.json`, and rule drift checks), and `scripts/eslint-rules.mjs` + `scripts/suppress.mjs` (rule-diff capture and bulk `@todo` file disables in `init`).
- **Plugin hooks (`.claude-plugin/marketplace.json`).** Wired on the `qoq` marketplace entry (rather than `hooks/hooks.json`, so `qoq-fullstack` users don't load them twice), qoq registers `scripts/agent-guard.mjs` on `PreToolUse` (enforcing per-agent tool/path policies for `qoq:qoq-*` subagents) plus `scripts/compact-hook.mjs` on `SessionStart` (`matcher: "compact"`) and `PostToolUse` (`matcher: "Bash"`). Because Claude Code re-attaches only the first 5,000 tokens of an invoked skill after compaction, `SKILL.md` puts its standing and agent rules first (with lookup tables in `references/usage.md`), and the `compact` hook sends a compacted [`execute`](./execute.md#how-does-execute-stay-light-on-context-during-long-runs) session back to read both `SKILL.md` (skipping Entry) and `references/execute.md` alongside `ticket-brief.mjs`. After a ticket or delivery `git commit` at 70% of the auto-compact window — respecting `CLAUDE_CODE_AUTO_COMPACT_WINDOW` or a saved `/autocompact` / `autoCompactWindow` setting before falling back to the model default — the hook prompts `execute` to offer `/compact` once per milestone. Both compaction hooks print nothing when no plan under `.qoq/plans/` is `in-progress`.

## Test and code conventions

The house rules for writing tests and production code live in the project's `.claude/rules/` — installed and kept current by [`/qoq doctor`](#how-does-qoq-doctor-repair-qoq-files-and-clauderules) and loaded automatically by path (`qoq.md`, `qoq-code.md`, `qoq-code-ts.md`, `qoq-tests.md`, `qoq-tests-react.md`, `qoq-tests-e2e.md`):

- **Tests:** `qoq-tests.md`, `qoq-tests-react.md`, and `qoq-tests-e2e.md` carry the house rules (`data-testid` element selection with role/label queries reserved for accessibility criteria, MSW at the network boundary, never asserting drifting copy or exact package versions, and fixing console warnings instead of muting stderr). They layer on `tdd`'s base (what a good test is, seams, mocking, the red → green loop) and `references/test-conventions.md` (which adds Vitest and Jest stderr-digest gating via [`@ladamczyk/vitest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/vitest-stderr-digest), [`@ladamczyk/jest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/jest-stderr-digest), and `scripts/stderr-new.mjs`, the shared bar for which cases are worth a test, and refusal-test rules requiring an allowed caller and complete fake). Always-loaded `qoq.md` exempts `qoq` runs from its check steps only and keeps the ban on weakening the gate and the same stderr-digest baseline comparison active wherever the skill doesn't make its own comparison (including ordinary code changes outside a `qoq` skill run).
- **Code:** `qoq-code.md` and `qoq-code-ts.md` state that names say what, comments say why, and pre-existing comments are removed only when false or carried by a name, type, or test in the same change. `references/code-conventions.md` adds what a run owes for a removed comment: quote it verbatim with its location and reason (and in the commit body when committed), and never remove pre-existing comments under `--decisions auto`. Local edits in `.claude/rules/` are yours and win over shipped defaults.

## Usage statistics

The skill counts its own runs the way the CLI counts its own, and asks before the first one. The answer is resolved by `scripts/stats.mjs` rather than by the model — the project's `qoq.config.*` first (the same `stats:` key the CLI writes, so [one answer covers both](../../index.mdx#usage-statistics)), then `~/.claude/qoq/consent.md` for projects with no config. A decline is recorded and never re-asked. Each run posts the literal tool name `"qoq-skill"` and the command that ran, e.g. `["fix"]` — never your code, file names, paths, config contents, findings, or project names.
