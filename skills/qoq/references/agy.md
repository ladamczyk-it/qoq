# Antigravity (`agy`) roles — _experimental_

Read this when `entry.mjs` printed an **engines** section with a role on `agy`.
No engines section means every role runs on Claude, and this file doesn't apply.

`agy` stands in for a qoq agent: today `qoq-sheriff` (role `sheriff`) and
`qoq-reviewer` (roles `review-spec`, `review-standards`). It **reads that
agent's own file** and returns its exact typed YAML, so routing, gates,
remediation and recording read it as they'd read the agent's. Every decision
stays on this thread, as before. `agy` never writes: it runs in plan mode, and
the probe refused it if its allowlist could write.

**The invariant: an `agy` result is used only when `agy-validate.mjs` says
`use`.** Every other outcome ends in the role's normal Claude dispatch, cold,
with the full brief. A flag may change who does a phase, never whether it gets
done.

## The engines map

`entry.mjs` resolves it once per top-level command (the `future.unstable_skill_agy_*`
keys, plus `--agy` when the user typed it and you re-ran
`entry.mjs --agy --engines-only`) and probes `agy` once. Hold it for the run:

- **Pass it down.** `execute`'s sweeps and reviews read the map `execute` got.
  Nothing re-greps the config or re-probes.
- **A `downgrade` verdict** (`AUTH_ERROR`, `BINARY_NOT_FOUND`, the bridge itself
  failing) sets every role to Claude for the rest of the run. Print
  `agy unavailable (<code>): <roles> run on Claude this run.` once. A `fallback`
  verdict changes nothing: the next phase tries `agy` again.
- **Native agents never see it.** Their brief is the same as with every flag off.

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

One bridge session per **phase**, named `qoq-<run id>-<name>`. It opens at the
phase's first call and is closed when the phase ends, on every exit path:
used, fallen back, user stop, error. Nothing carries `agy` context across
phases, the way nothing carries it across cold agent dispatches.

| Phase                      | `<name>`                                          | Closed when                                                |
| -------------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| standalone `review`        | `review-spec`, `review-standards`                 | the report is printed (after any question)                 |
| standalone `sheriff`       | `sheriff`                                         | the remediation loop ends, or the findings are handed over |
| `execute` milestone `<n>`  | `m<n>-sheriff`, `m<n>-review-spec`, `…-standards` | the milestone's gate passes, or it ends `blocked`          |
| `execute` ticket sweep     | `m<n>-t<id>-sheriff`                              | that sweep's findings are routed                           |
| `execute` end-of-plan pass | `plan-review-spec`                                | the gap decisions are made                                 |

```bash
node <skill>/scripts/agy-bridge.mjs --session qoq-<run id>-<name> close
```

At the end of the command, `ls /tmp/claude-agy-ipc-qoq-<run id>-*.sock` must
list nothing. Close any leftover and log it as `tool-error`.

## Dispatch

Write the payload to `<os tmpdir>/qoq-agy/<run id>-<name>.json`, then send it
through the validator, with the Bash timeout at 600000:

```bash
node <skill>/scripts/agy-bridge.mjs --session qoq-<run id>-<name> send --stdin < <payload> \
  | node <skill>/scripts/agy-validate.mjs --role sheriff|review-spec|review-standards --mode <mode>
```

```json
{
  "prompt": "<below>",
  "cwd": "<absolute repo or clone path>",
  "mode": "plan",
  "addDirs": ["<absolute real path of <skill>>"],
  "skills": ["code-review"],
  "timeoutMs": 480000
}
```

`skills` is `["code-review"]` for both reviewer axes and `[]` for the sheriff.
Two axes go out in one message, like the native pair: they only read.

The prompt opens with the role and nothing of its own about the job: the agent
file is the one contract on both engines, so an edit to it reaches both.

````
You are `qoq-<agent>`. Read <skill>/agents/qoq-<agent>.md and follow it exactly,
including its inputs, its severity and confidence rules, and its **What you
return** block, which is your entire output: end on that one ```yaml block.
Cite locations as repo-relative `path:line`, never as links.
Run git commands in your workspace directory, without -C.

<the inputs the reference builds for the native dispatch, verbatim, paths absolute>
````

## The validator's verdict

| `verdict`    | Do                                                                                                                                                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `use`        | The block after `---` is the agent's return. Route it exactly as the reference says.                                                                                                                                                                                 |
| `followup`   | One `send` on the same session, then validate with `--followup`. `MALFORMED`: "Your return didn't validate: `<reason>`. Reply with the corrected ```yaml block only." `ACTION_DENIED`: "Your last action was denied. Don't retry it; answer from what you can read." |
| `ask`        | The reference's question step: ask the user the text after `---`, and write any context line it keeps. Then `send` only the answer on the same session, validated with `--followup`. A fallback after it carries the answer in the native brief.                     |
| `permission` | Ask the user about the paths after `---`. Yes → resend the full payload on the same session with those directories added to `addDirs`, validated with `--followup`. No → the fallback.                                                                               |
| `fallback`   | Close the session, then the native dispatch.                                                                                                                                                                                                                         |
| `downgrade`  | Close the session, then the native dispatch, and the map's downgrade above.                                                                                                                                                                                          |

A `followup` verdict on a `--followup` call never happens: the validator turns
it into `fallback`, so `agy` gets one second chance per call and no loop.
`ACTION_DENIED` is never "no findings".

**The native dispatch is the one the reference makes with every flag off**,
fresh and cold, with the full brief. Nothing from the `agy` attempt goes into
it, partial findings included: an unverified finding in the brief anchors the
judgment that is supposed to replace it. Review falls back **per axis**: a used
`agy` axis stands beside a native one.

**A recheck is cold too.** Within the phase, run
`node <skill>/scripts/agy-bridge.mjs --session qoq-<run id>-<name> reset`, then
send the full recheck brief on the same session. `reset` drops the
conversation and keeps the daemon. A primed reader shares the blind spots of
its own first pass. If the session is gone, the send starts a new one.

## Naming the engine

Whoever reads the result must know which model judged it:

- **Reports and the sign-off** name each section's engine: `sheriff (agy)`,
  `review: spec (agy), standards (Claude Code, agy failed: MALFORMED)`.
- **Every fallback** is named the same way, in the report or the approval:
  `<role>: agy failed (<code>), ran on Claude Code`.
- **The Log** gets the failure line before the native run's lines, in the shape
  the retro reads: `qoq-sheriff@agy FAIL — tool-error — ACTION_DENIED: read_file`.
  A downgrade adds `agy downgraded — <code> — every role on Claude from here`.
- **Gate evidence** names the engine per verdict:
  `sheriff (agy): 0 high · review spec (agy): 2 medium · standards (agy): clean`.

Record the engine that actually produced the result, not the one asked for.
