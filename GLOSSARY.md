# QoQ CLI tools

How the qoq CLI's tools are grouped by how often they run.

## Language

**Per-run tool**:
A tool that runs on every full qoq run and in `staged`: format, lint, jscpd, knip, stylelint, structurelint, skillslint, justify-disable.
_Avoid_: core tool, always-on tool

**Lint step**:
The per-run tool named `lint` that checks or fixes JS/TS code. Replaces the tool named `eslint`.
_Avoid_: eslint step, linter tool

**Lint engine**:
The program the lint step runs, set by `lint.engine`: `eslint` (default) or `oxlint`.
_Avoid_: linter backend, provider

**Format step**:
The per-run tool named `format` that checks or writes formatting. Replaces the tool named `prettier`.
_Avoid_: prettier step, formatter tool

**Format engine**:
The program the format step runs, set by `format.engine`: `oxfmt` (default) or `prettier`.
_Avoid_: formatter backend, provider

**Periodic tool**:
An optional, advisory tool that runs on a full run at most once per period when named in `periodic.tools`, or whenever named on the command line: outdated, check-engine, check-target.
_Avoid_: optional tool (stylelint is optional too), sprint tool, scheduled tool

**Period**:
The number of days a periodic tool waits after a successful scheduled run before it is due again; `periodic.every`, default 14, where 0 means every full run.
_Avoid_: sprint, schedule, interval

**Periodic lock**:
The per-tool marker file whose age says when that periodic tool last completed a scheduled run.
_Avoid_: timestamp, cache

**Tool**:
One of the checks a run schedules: a **Per-run tool** or a **Periodic tool**. Selfcheck is not a tool.
_Avoid_: module, executor (that is the code that drives a tool)

**Selfcheck**:
The config health check that runs once after every scheduled tool has settled and reports into the summary.
_Avoid_: basic executor

**Findings**:
A tool finishing normally with lint, format or duplication results to report. Downstream tools still run.
_Avoid_: error (ambiguous with crash)

**Crash**:
A tool that could not finish: its config or runtime failed. Its dependents are skipped, and the run exits 2.
_Avoid_: fatal, exception, failure

**Tool status**:
Where a tool stands in a run: `pending`, `running`, `done`, `failed` (findings or crash), or `skipped` (with a reason: disabled, not selected, not due, no matching files, upstream crashed).

**Wave**:
The set of tools whose dependencies have all settled, so they may start now.

**Accordion row**:
A tool's one-line entry in the interactive view, showing its status, metric and duration.

**Connected view**:
An expanded accordion row that tails that tool's live or buffered output.
_Avoid_: attach, focus

**Run log**:
The captured output of one tool from the last run, which `qoq logs <tool>` prints.
