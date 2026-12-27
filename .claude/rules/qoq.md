# QoQ quality gate

This project checks quality with the `qoq` CLI, configured in `qoq.config.*`:

- `npm run qoq:check` reports findings and changes nothing.
- `npm run qoq:fix` applies the automatic fixes.

During a `qoq` skill run, the skill's own gate replaces steps 1 and 2 below. It runs this same `qoq:check` through the skill's `check.mjs`, which prints a short digest. Everything else here still applies; where the skill makes its own stderr comparison, that one counts.

The skill's hook stays on after the run. If it refuses `npm run qoq:check`, use the `check.mjs` command it prints, which runs the same script.

For any task that changes the project:

1. Before the first change, run `npm run qoq:check`. If it already fails, stop, report the findings and ask whether to fix them first or carry on.
2. After the change, run `npm run qoq:check`. If it fails, you can try the autofix with `npm run qoq:fix`, then check again. Finish only when the check passes.
3. Never get a pass by disabling a rule, skipping a test, loosening an assertion or weakening the gate. If the bar can't be met, report that.

## Stderr digest

This applies when the Vitest or Jest config lists `@ladamczyk/vitest-stderr-digest` or `@ladamczyk/jest-stderr-digest` in `reporters`. The report is the path in the reporter's `outputFile` option, else `.vitest/stderr-digest/report.json` for Vitest, and `JEST_STDERR_DIGEST_OUTPUT` or `.jest/stderr-digest/report.json` for Jest.

For any task that changes code:

1. Before the first change, run the tests and copy the report to `baseline.json` next to it.
2. After the change, run the same test command and compare. Every run overwrites the report.
3. An entry is new when the first line of its `message` isn't in the baseline, ignoring absolute paths, hex ids and numbers, or its `files` names a file the matching baseline entry doesn't. A higher `count` alone isn't new, and entries already in the baseline aren't yours.
4. Fix the cause of every new entry, never by muting stderr. If you can't, quote the entry and report the task as not done.

A task that changes nothing needs no check.

<!-- qoq asset 9c24013 -->
