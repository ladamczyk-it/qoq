# Test conventions

The house rules for writing specs in a QoQ project, layered on **`tdd`** — the
base: what a good test is, seams, mocking at system boundaries only, the
anti-patterns, the red → green loop. Its `SKILL.md` is preloaded into every
agent that writes or reviews a spec, and `tests.md` and `mocking.md` sit in its
base directory; this file adds what's specific to
QoQ and wins where the two conflict. The project's own `testing-gate.md` — the
file named on the record's `conventions` field — wins over both. That file is
human-written and knows things this skill can't infer.

**Readable on its own.** Nothing below depends on the rest of the skill, which is
deliberate: most tests in a plan-driven project aren't written by `qoq test` at
all, but by `qoq-developer` implementing the feature they cover. What it won't
give you is the runner, the `globals` setting, or the run commands; those are on
the record.

## React Testing Library

When the record's `react` field is true:

- `userEvent` over `fireEvent` — a click dispatches the full event sequence a
  browser would, not the single event `fireEvent` fires. Its methods are async:
  `await userEvent.click(...)`, never a bare call.
- Select every element a spec reads or acts on (what it asserts, clicks or
  types into) by `data-testid` (`getByTestId`); a `getByText` on a button is
  still a selection. Copy, roles and labels change with design and
  translation, and a test ID changes only when someone means it to. When the
  element has none, add one to the component. Even `qoq-tester`, which
  otherwise never touches source, may make that one edit. Query by role or
  label (`getByRole`, `getByLabelText`) only where the criterion itself is about
  accessibility. Whether the query is `screen.getByTestId(...)` or destructured
  off `render()` is a free choice; this repo's lint config has no preference.
- Query the DOM **only** through Testing Library's own functions. Reaching past
  them into `container.querySelector` couples the test to markup structure and
  bypasses the test-ID contract above.
- `waitFor` over older callback-style async utilities for anything that resolves
  asynchronously — effects, data fetching, debounced updates.

Playwright specs follow the same rule: `page.getByTestId(...)` first, role and
label queries for accessibility criteria.

## MSW

Intercept API calls at the network boundary in UI↔API integration tests rather
than mocking the fetch/HTTP client. Mocking the client couples the test to _how_
the request is made; intercepting couples it to _what_ the API contract is, which
is what the test should care about.

## Vitest stderr digest

A green run that prints warnings isn't finished: an `act()` warning, a key
warning or a stray `console.error` is a bug the suite noticed and didn't report.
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

**Fix the cause.** Usually that's an un-awaited update, a request nobody mocked,
or a missing `key`. When the code under test logs on purpose, as part of its
contract, spy on `console.error`/`console.warn` in that spec and assert the call.
That tests the log and keeps it out of stderr. Never mute stderr wholesale: no
global console mock in a setup file, no `onConsoleLog` filter, no `silent`. Each
of those hides the next real warning along with this one.

## Don't assert what drifts

A spec pinned to a value someone else owns breaks when that owner changes it,
and the cheapest fix is to copy the new value in. That kind of spec stops
testing anything. Two values drift like this:

- **Copy.** Translators and designers rewrite it without touching behaviour. In
  an i18n project, render with the i18n layer returning keys: use the project's
  own test setup when it has one, else a `t` that returns its key. Then assert
  the key, as in `toHaveTextContent('order.retry')`, never the translated
  value. Hardcoded copy in a project without i18n drifts the same way, so
  assert the element (by `data-testid`) and its state or behaviour, not its
  wording. Text the spec passes in as data, like an error message prop, is
  not copy and can be asserted.
- **Versions.** No spec asserts an exact version: not the package's own
  `package.json` version, not a dependency's, and not one inside a snapshot or
  printed output. Pinning and ranges are npm's and the lockfile's job. A spec
  may check that a version is present or well-formed, but not what it is.

## Writing lint-clean by construction

QoQ's own `eslint-v9-{js,ts}-{jest,vitest}(-rtl)` configs hard-enforce these on
spec files. `qoq fix` would catch a violation anyway, but writing to them up
front leaves the gate nothing to do — treat them as how a valid test is
structured, not a pass to run afterwards:

- **No focused or disabled tests** — no `.only`, `.skip`, `fit`, `xit`,
  `fdescribe`, `xdescribe`. A skipped test is a coverage gap wearing the disguise
  of a real one.
- **Every `describe`/`it`/`test` title is a real, unique, non-empty string**
  within its scope — duplicate titles make a failure ambiguous about which test
  broke.
- **Every test contains at least one assertion.** A test with no `expect` always
  passes and asserts nothing.
- **Never gate a test's registration on an `if`.** A conditionally registered
  `it`/`describe` can silently vanish depending on environment. Same inside the
  body: `if (x) expect(...)` checks one path per run — split it into two tests.
- **`await` the test body instead of returning it.** Returning a promise works by
  accident in some runners and not others; `await` puts the failure where you can
  see it.
- **Declare each lifecycle hook once per block, in natural order** — `beforeAll`
  → `beforeEach` → `afterEach` → `afterAll`. Two `beforeEach` calls in one
  `describe` almost always means the setup should be merged.
- **Keep `describe` nesting shallow** — more top-level blocks, or a second file,
  rather than three levels deep.
- **Pass a message or matcher to `toThrow`.** A bare `expect(fn).toThrow()` only
  proves _something_ threw.
- **`toBe` for primitives, `toStrictEqual` for objects, over a bare `toEqual`.**
  `toEqual` ignores `undefined`-valued keys and prototype differences — it treats
  a class instance and an equivalent plain object as equal, which hides real bugs.
- **Match the matcher to the value's actual type** (TypeScript projects) — no
  `.toHaveLength()` on a non-array, no `.toBeCloseTo()` on a non-number.
- **Don't let a snapshot grow large.** A multi-hundred-line snapshot nobody
  reviews isn't an assertion — assert the fields that matter.

If the target project turns out to be on a different ESLint setup these are still
sound defaults, just no longer independently enforced there.

## Relaxations in test files

Three checks that apply to production code are deliberately **off** in spec
files: two in this repo's `eslint-v9-ts-*` test configs, and JSCPD through its
default ignore. They're worth knowing so you don't over-engineer test code to
satisfy a check that isn't running:

- `@typescript-eslint/no-unsafe-assignment`/`-argument`/`-member-access`. A
  loosely-typed mock doesn't need casting gymnastics.
- `sonarjs/no-duplicate-string`. Repeating an expected error message across
  several `expect` calls doesn't need hoisting into a constant for this rule's
  sake — only if it genuinely reads better.
- **JSCPD**, which ignores `**/*.spec.*` and `**/*.test.*` by default. An
  expected value pinned from source stays a literal in the spec: importing it
  makes the assertion compare the code with itself, so it can never fail. If
  JSCPD still flags spec against source, the project's `jscpd.ignore` is missing
  that spec's glob — the fix is that glob in `qoq.config`, never a change to
  either file.
