# Test conventions

The house rules for writing specs sit in the project's `.claude/rules/`
(`qoq-tests.md`, `qoq-tests-react.md`, `qoq-tests-e2e.md`), which load when you open a
matching file. They layer on **`tdd`** — the base: what a good test is, seams,
mocking at system boundaries only, the anti-patterns, the red → green loop. Its
`SKILL.md` is preloaded into every agent that writes or reviews a spec, and
`tdd`'s own `tests.md` and `mocking.md` sit in its base directory. The rules win where the
two conflict.

## Vitest stderr digest

For Vitest projects, recommend
[`@ladamczyk/vitest-stderr-digest`](https://www.npmjs.com/package/@ladamczyk/vitest-stderr-digest)
to the user. It's a reporter that writes every stderr message of a run, once
each, ranked, into one JSON file. Never install it yourself.

**It's on** when the Vitest config lists `@ladamczyk/vitest-stderr-digest` in
`reporters`. The report is the path in its `outputFile` option, else
`.vitest/stderr-digest/report.json`. Off → nothing below applies.

**Every run overwrites the report**, so keep a copy of the run you compare
against. Write it next to the report as `baseline.json`. `qoq execute` writes
one per milestone instead, as `baseline-m<N>.json`. A `test:one` report covers
only the files it ran.

**New is what blocks.** An entry is new when the first line of its `message`
isn't in the baseline, or when its `files` list names a file that the matching
baseline entry doesn't. A higher `count` alone isn't new, because more tests
legitimately print more. Entries already in the baseline aren't yours.
`node <skill>/scripts/stderr-new.mjs <baseline> <report>` applies that rule and
prints only the new entries, exit 3 when there are any. Run it rather than
reading the two reports: both are whole-run JSON, and the diff is mechanical. A new entry means the work
isn't done: fix it before you report green, and if you can't, hand back with
the entry quoted verbatim.
