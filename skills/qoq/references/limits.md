# Spending limits for `qoq execute`

`--session-limit <pct>` and `--weekly-limit <pct>` cap how much of the 5-hour
and 7-day limits this run may consume, on Claude and on `agy` alike. A `-cc` or
`-agy` suffix (`--session-limit-agy 80`) caps one engine and wins over the plain
flag. An engine no flag names has no gate; one with a single window gets 100 for
the other.

## The check

Run it **before dispatching each ticket**: the numbers move while the run does.

```bash
node <skill>/scripts/usage-check.mjs <the user's limit flags> --check <engines>
```

- **Flags** go as the user typed them, none added. A default filled in here
  would arm an engine the user left alone.
- **`<engines>`** is what is still gated: `claude`, plus `agy` while the engines
  map has a role on `agy` (`claude,agy`). If an `-agy` flag was given and no role
  is on `agy`, say once that it has nothing to cap.

Show its stdout to the user verbatim before the dispatch: a gate they can't see
working isn't the one they asked for. A `<engine> usage unavailable` line is
reported and doesn't stop the run; an outage must not wedge a plan.

## On exit 1

Each `LIMIT REACHED: <engine>` or `USED UP: <engine>` line is one engine to ask
about. Claude first: if the user parks there, the `agy` answer no longer matters.

**Claude** (either line). Ask whether to carry on anyway.

- Yes → drop `claude` from `--check` for the rest of the run. Usage only climbs,
  and asking again each ticket repeats the question.
- No → **park**. Don't offer to move Claude's work to `agy`: it takes only its
  own roles.

**agy, `LIMIT REACHED`.** Ask whether to carry on using `agy` past the limit.

- Yes → drop `agy` from `--check` for the rest of the run.
- No → the next question.

**agy, `USED UP`, or a no above.** Ask whether to continue on Claude Code only.

- Yes → set every role to Claude for the rest of the run, as
  [agy.md](agy.md)'s downgrade does, drop `agy` from `--check`, and log
  `agy downgraded — LIMIT — every role on Claude from here`. The Claude gate
  stays as it was.
- No → **park**.

Say in each question that the answer holds for the rest of this run.

## Park

End the run cleanly: the ticket keeps its status, and `qoq execute <plan>`
resumes it once the window rolls over. It is **not** `blocked`, and it files
**no** estimate outcome: nothing was dispatched, so there's no call to grade.
