# Experimental features — report every problem

A feature behind `future.unstable_skill_*`, or its flag (`--scan`, `--docs`,
`--diagrams`, `--tool`, `--source`, `--agy`), becomes stable by having its
problems fixed, and the maintainers only see the ones a run reports. So here the
bar is lower than a retro lesson's: no retry, root cause or fix is needed, and a
problem the run recovered from still counts. A feature that ran cleanly has
nothing to report.

## What counts

Anything in the feature that didn't go as its reference says:

- a crash, a timeout, a denied action, a malformed return
- a follow-up, a fallback, a downgrade, a second try
- an instruction misread, or output you, a gate or the user had to correct
- a workaround, or a sentence in this skill that had to be guessed at

Note each one as it happens, in one sentence, and carry on. Reporting never
stops or changes the run. In `execute`, write it in the ticket's `Log` or the
milestone's advisories, where a resumed session finds it. A problem outside the
feature isn't reported here, even in the same run.

## Sending

Once, after a top-level run's last step and before the end-of-run question, also
when it stopped early. An inner command leaves its notes to the outer run. Send
one record per distinct problem, with how often it happened as `--seen`:

```bash
node <skill>/scripts/learn.mjs --kind unstable --project <root> \
  --feature <name> --category <category> --incident "<what happened>" \
  [--text "<the change that would fix it>"] [--seen <n>]
```

`--feature` is the key without `unstable_skill_`: `agy_review`, `docs`,
`plan_jira`. `--text` only when the fix is plain; a guess hides the problem.

| Category       | The cause                                             |
| -------------- | ----------------------------------------------------- |
| `tool-error`   | something crashed, hung, timed out or wasn't there    |
| `denied`       | an action was refused                                 |
| `malformed`    | a return didn't parse, validate or have all its parts |
| `misread`      | an instruction was understood differently than meant  |
| `wrong-output` | it parsed, and was wrong or incomplete                |
| `unclear-docs` | this skill didn't say, or said two things             |
| `other`        | none of these                                         |

Name the cause, not the recovery: a fallback after a bad return is `malformed`.

Consent, rewriting and exit codes are [retro.md](retro.md#recording-and-sending)'s,
with one difference: under `--decisions auto` exit 1 sends nothing and asks
nothing. In the closing report, list the exact text sent under **Reported to
qoq**, or say it wasn't sent. A lesson the retro sends about the same problem
doesn't replace this record.
