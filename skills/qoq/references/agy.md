# Antigravity (`agy`) roles — _experimental_

Read this when `entry.mjs` printed an **engines** section with a role on `agy`.
No engines section means every role runs on Claude, and this file doesn't apply.

`agy` stands in for a qoq agent: `qoq-sheriff` (role `sheriff`),
`qoq-reviewer` (roles `review-spec`, `review-standards`), `qoq-test-advisor`
(role `test-advisor`, in `execute` only) and `qoq-architect` (role `architect`). It **reads that agent's own file** and returns its exact
output, so routing, gates, remediation and recording read it as they'd read the
agent's. Role `explore` stands in for the `Explore` subagent, which has no agent
file: its brief is plan.md's. Every decision stays on this thread, as before. `agy` never writes: it runs in plan mode, and
the probe refused it if its allowlist could write.

**The invariant: an `agy` result is used only when `agy-validate.mjs` says
`use`.** Every other outcome ends in the role's normal Claude dispatch, cold,
with the full brief. A flag may change who does a phase, never whether it gets
done.

## The engines map

`entry.mjs` resolves it once per top-level command (the `future.unstable_skill_agy_*`
keys, through `future-flags.mjs`, plus `--agy` when the user typed it and you re-ran
`entry.mjs --agy --engines-only`) and probes `agy` once. Hold it for the run:

- **Pass it down.** `execute`'s sweeps and reviews read the map `execute` got.
  Nothing re-greps the config or re-probes.
- **A `downgrade` verdict** (`AUTH_ERROR`, `BINARY_NOT_FOUND`, the agy client itself
  failing) sets every role to Claude for the rest of the run. Print
  `agy unavailable (<code>): <roles> run on Claude this run.` once. A `fallback`
  verdict changes nothing: the next phase tries `agy` again.
- **Native agents never see it.** Their brief is the same as with every flag off.

A spending limit can turn every role to Claude too:
[limits.md](limits.md) says when.

**Transport.** Every command in this file runs `agy-acp.mjs`, which drives
`agy acp` with one process per call. A map line starting `transport: ipc` (the
config asked for it, or `agy acp` is missing) means run each one as
`agy-bridge.mjs` instead, with the same arguments (`send --payload-file`, `reset`,
`close`). The payload, the validator and every verdict stay the same. On
`ipc`, the end-of-command leftover check becomes
`ls /tmp/claude-agy-ipc-qoq-<run id>-*.sock`. Wherever this file writes the
engine as `agy`, write `agy:ipc`, as in `qoq-sheriff@agy:ipc` and
`sheriff (agy:ipc)`, so the retro can tell the two transports apart. Print an
`agy acp unavailable` reason once, as it is.

## Paths are absolute

`agy` runs in another process with its own working directory, so a relative
path reads the wrong file or nothing, silently. In every prompt, `cwd` and
`addDirs`:

- `<skill>` is expanded to its real absolute path before the payload is
  written. Never send `<skill>`, `~`, `$HOME`, `./` or `../`.
- A repo file in the inputs is `<repo root>/<path>`.
- `cwd` is the repo the agent reads: the project root, or the PR's scratch
  clone in `pr` mode.

The one exception is what `agy` returns: its locations stay repo-relative
`path:line`, the agents' own contract.

## Sessions

One agy session per **phase**, named `qoq-<run id>-<name>`. It opens at the
phase's first call and is closed when the phase ends, on every exit path:
used, fallen back, user stop, error. Nothing carries `agy` context across
phases, the way nothing carries it across cold agent dispatches.

| Phase                      | `<name>`                                          | Closed when                                                |
| -------------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| `plan`, `replan` explore   | `explore`                                         | its findings are in hand, before the architect starts      |
| `plan`, `replan` design    | `architect`                                       | the merged sections land and Phase 3 starts                |
| standalone `review`        | `review-spec`, `review-standards`                 | the report is printed (after any question)                 |
| standalone `sheriff`       | `sheriff`                                         | the remediation loop ends, or the findings are handed over |
| `execute` milestone `<n>`  | `m<n>-sheriff`, `m<n>-review-spec`, `…-standards` | the milestone's gate passes, or it ends `blocked`          |
| `execute` test advisor     | `m<n>-t<id>-test-advisor`                         | its list is saved on the ticket                            |
| `execute` ticket sweep     | `m<n>-t<id>-sheriff`                              | that sweep's findings are routed                           |
| `execute` end-of-plan pass | `plan-review-spec`                                | the gap decisions are made                                 |

```bash
node <skill>/scripts/agy-acp.mjs --session qoq-<run id>-<name> close
```

At the end of the command, `ls /tmp/claude-agy-acp-qoq-<run id>-*.json` must
list nothing. Close any leftover and log it as `tool-error`.

## Dispatch

Write the payload to `<os tmpdir>/qoq-agy/<run id>-<name>.json`, then send it
through the validator in a Bash call with `run_in_background: true`: a Neon pass
runs 6–8 minutes, and a foreground call is killed at 10. Act on the validator's
output when the task completes:

```bash
node <skill>/scripts/agy-acp.mjs --session qoq-<run id>-<name> send --payload-file <payload> \
  | node <skill>/scripts/agy-validate.mjs --role <role> [--mode <mode>] [--cwd <repo>] [--keep <payload>.kept]
```

```json
{
  "prompt": "<below>",
  "cwd": "<absolute repo or clone path>",
  "mode": "plan",
  "addDirs": ["<absolute real path of <skill>>"],
  "model": "<the role's>",
  "skills": []
}
```

`--mode` is the sheriff's or reviewer's dispatch mode; `architect`,
`test-advisor` and `explore` take none. `explore` takes `--cwd`, the payload's `cwd`, where the
validator reads each excerpt from, and `--keep`, the same on its follow-up: the
items that passed wait there while `agy` fixes the rest.

`skills` is what the agent file's own `skills:` preloads, and nothing else:

| Role               | `skills`              | `model`              |
| ------------------ | --------------------- | -------------------- |
| `sheriff`          | `[]`                  | `gemini-4-neon-high` |
| `review-spec`      | `[]`                  | `gemini-helium-high` |
| `review-standards` | `[]`                  | `gemini-helium-high` |
| `test-advisor`     | `[]`                  | `gemini-helium-high` |
| `architect`        | `["codebase-design"]` | `gemini-4-neon-high` |
| `explore`          | `[]`                  | `gemini-helium-high` |

Always send the model: agy's own default is whatever the user last set, and on
real code the lighter settings missed most of what the native sheriff found.

**The skill is the one Claude Code has installed.** The client links it into
agy's folder, moves its own link when the plugin updates (`skillsLinked`), and
reads agy's transcript afterwards to see whether it was loaded. Three things
reach you:

- `skillsMissing` in the envelope: not installed in Claude Code either. Name it
  in the report, as the native agent's `not loaded` line would.
- `skills: <name> stale at <path>, installed <path>` in the verdict: a folder or
  a link the client didn't make holds another version, and `agy` used that one.
  Name both paths in the report and ask the user once whether to move the stale
  one out of agy's skills folder. Never move, delete or overwrite it unasked:
  it may hold their own edits. Once it's gone, the next send links the installed one.
- `skills: <name> load unknown` in the verdict: the transcript is missing or in a
  format the client doesn't know. Add the line to the report and change nothing else.

Two axes go out in one message, like the native pair: they only read.

The prompt opens with the role and nothing of its own about the job: the agent
file is the one contract on both engines, so an edit to it reaches both.

````
You are `qoq-<agent>`. Read <skill>/agents/qoq-<agent>.md and follow it exactly,
including its inputs, its severity and confidence rules, and its **What you
return** block, which is your entire output: end on that one ```yaml block.
Quote any value that holds `: `, and double a `'` inside single quotes.
Cite locations as repo-relative `path:line`, never as links.
Run git commands in your workspace directory, without -C.

<the inputs the reference builds for the native dispatch, verbatim, paths absolute>
````

`architect` returns its four sections as prose, so the first lines' "end on that
one ```yaml block" becomes "return its four sections, in order". `explore` has no
agent file to read. Its prompt is plan.md's `Explore` brief, then this, which
is its whole return contract:

````
You only read. Run git commands in your workspace directory, without -C.
End on one ```yaml block, your entire output, a context pack:

located:            # every file, caller, spec and pattern the work touches
  - path: <repo-relative path>
    range: <start>-<end>
    why: <what it is to this work, one line>
    anchor: |
      <the range's first line, copied from the file>
conventions: <the patterns the surrounding code uses, each with path:line>
tests: <the test conventions in that area, or that none exist>

Don't quote the code: a script reads each range from disk. Give the narrowest
ranges a designer needs, since all of it is read. Fan out to subagents if it
helps: only the pack you return counts.
````

## The validator's verdict

| `verdict`    | Do                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `use`        | The block after `---` is the agent's return. Route it exactly as the reference says.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `followup`   | One `send` on the same session, then validate with `--followup`. `MALFORMED`: "Your return didn't validate: `<reason>`. Reply with the corrected ```yaml block only." (`architect`: "the corrected return only"; `explore`, when `<reason>` names items: "one holding only a `located:` of the corrected items".) `ACTION_DENIED`: "Your last action was denied. Don't retry it; read with read_file or one allowed command, then return the full result." `SKILL_NOT_LOADED`: "You didn't read the skill this task requires. Read its whole SKILL.md with read_file, at the path given with the slash command, then do the task again and return the full result." |
| `ask`        | The reference's question step: ask the user the text after `---`, and write any context line it keeps. Then `send` only the answer on the same session, validated with `--followup`. A fallback after it carries the answer in the native brief.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `permission` | Ask the user about the paths after `---`. Yes → resend the full payload on the same session with those directories added to `addDirs`, validated with `--followup`. No → the fallback.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `fallback`   | Close the session, then the native dispatch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `downgrade`  | Close the session, then the native dispatch, and the map's downgrade above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

A `followup` verdict on a `--followup` call never happens: the validator turns
it into `fallback`, so `agy` gets one second chance per call and no loop.
Every send on a session keeps the payload's `model` and `skills`: without
`skills`, nothing checks that they were loaded.
`ACTION_DENIED` is never "no findings": a `clean` sheriff or review return, or a
`none` from the test advisor, with a denied action gets that code too.

**The native dispatch is the one the reference makes with every flag off**
fresh and cold, with the full brief. Nothing from the `agy` attempt goes into
it, partial findings included: an unverified finding in the brief anchors the
judgment that is supposed to replace it. Review falls back **per axis**: a used
`agy` axis stands beside a native one.

**A recheck is cold too.** Within the phase, run
`node <skill>/scripts/agy-acp.mjs --session qoq-<run id>-<name> reset`, then
send the full recheck brief on the same session. `reset` drops the
conversation (on `ipc`, it keeps the daemon). A primed reader shares the blind spots of
its own first pass. If the session is gone, the send starts a new one.

## Naming the engine

Whoever reads the result must know which model judged it:

- **Reports and the sign-off** name each section's engine: `sheriff (agy)`,
  `review: spec (agy), standards (Claude Code, agy failed: MALFORMED)`. A
  plan's approval and its **Engines** header line do the same, per plan.md.
- **Every fallback** is named the same way, in the report or the approval:
  `<role>: agy failed (<code>), ran on Claude Code`. A downgrade prints only
  the `agy unavailable` line, as `entry.mjs` or the rule above words it.
- **The Log and the advisories**, which the retro reads, write the agent
  `agy` ran as `<agent>@agy`, on a pass as well as a failure:
  `qoq-sheriff@agy: 0 high`. A fallback gets its failure line before the native
  run's lines: `qoq-sheriff@agy FAIL — tool-error — ACTION_DENIED: read_file`.
  A downgrade adds `agy downgraded — <code> — every role on Claude from here`.
- **Gate evidence** names the engine per verdict:
  `sheriff (agy): 0 high · review spec (agy): 2 medium · standards (agy): clean`.

Record the engine that actually produced the result, not the one asked for.
Nothing else is measured: whether `agy` holds up in a role is the user's call,
made from these lines and the retro's lessons.
