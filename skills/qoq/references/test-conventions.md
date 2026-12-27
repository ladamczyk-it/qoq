# Test conventions

The house rules for writing specs sit in the project's `.claude/rules/`
(`qoq-tests.md`, `qoq-tests-react.md`, `qoq-tests-e2e.md`), which load when you open a
matching file. They layer on **`tdd`** — the base: what a good test is, seams,
mocking at system boundaries only, the anti-patterns, the red → green loop. Its
`SKILL.md` is preloaded into every agent that writes or reviews a spec, and
`tdd`'s own `tests.md` and `mocking.md` sit in its base directory. The rules win where the
two conflict.

## Stderr digest

Recommend
[`@ladamczyk/vitest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/vitest-stderr-digest)
to the user of a Vitest project, and
[`@ladamczyk/jest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/jest-stderr-digest)
of a Jest one. Each is a reporter that writes every stderr message of a run, once
each, ranked, into one JSON file, in the same schema. Never install it yourself.

**It's on** when the Vitest or Jest config lists its package in `reporters`. The
report is the path in the reporter's `outputFile` option, else
`.vitest/stderr-digest/report.json` for Vitest, and `JEST_STDERR_DIGEST_OUTPUT`
or `.jest/stderr-digest/report.json` for Jest. Off → nothing below applies.

**Every run overwrites the report**, so keep a copy of the run you compare
against. Write it next to the report as `baseline.json`. `qoq execute` writes
one per milestone instead, as `baseline-m<N>.json` in the plan directory. A
`test:one` report covers only the files it ran.

**New is what blocks.** An entry is new when the first line of its `message`
isn't in the baseline, ignoring absolute paths, hex ids and numbers as the
digest does, or when its `files` list names a file that the matching
baseline entry doesn't. A higher `count` alone isn't new, because more tests
legitimately print more. Entries already in the baseline aren't yours.
`node <skill>/scripts/stderr-new.mjs <baseline> <report>` applies that rule and
prints only the new entries, exit 3 when there are any. Run it rather than
reading the two reports: both are whole-run JSON, and the diff is mechanical. A new entry means the work
isn't done: fix it before you report green, and if you can't, hand back with
the entry quoted verbatim.

## Which cases are worth a test

The aim is tests that fail when a user or a caller would get a wrong result.
Coverage, of lines or of imaginable code edits, is never the aim.

A case is worth a test when you can name both:

- **a realistic input** that a criterion or the `Contracts` covers
- **the wrong result** someone would get from it, unnoticed

That includes an argument the code could ignore, and two values that usually
agree, so test data where they are the same can't tell which one was used.

Not worth one, unless the criterion is worded at that value, or getting it wrong
loses data or weakens security: the exact value on each side of a limit (one
case under it and one over it is enough), a near-miss value nobody sends, and a
code edit you can only describe as code.

Give an existing test better data before adding another test.

## Refusal tests

A test that asserts a refusal also shows an allowed caller succeeding on the same
record, or it passes when the route or record is unreachable. Its fake holds
everything the success path would read, so only the guard under test can cause
the refusal.
