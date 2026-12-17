# QoQ CLI tools

How the qoq CLI's tools are grouped by how often they run.

## Language

**Per-run tool**:
A tool that runs on every full qoq run and in `staged`: prettier, eslint, jscpd, knip, stylelint, structurelint, skillslint, justify-disable.
_Avoid_: core tool, always-on tool

**Periodic tool**:
An optional, advisory tool that runs on a full run at most once per period when named in `periodic.tools`, or whenever named on the command line: outdated, check-engine, check-target.
_Avoid_: optional tool (stylelint is optional too), sprint tool, scheduled tool

**Period**:
The number of days a periodic tool waits after a successful scheduled run before it is due again; `periodic.every`, default 14, where 0 means every full run.
_Avoid_: sprint, schedule, interval

**Periodic lock**:
The per-tool marker file whose age says when that periodic tool last completed a scheduled run.
_Avoid_: timestamp, cache
