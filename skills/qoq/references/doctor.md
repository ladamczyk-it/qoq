# `qoq doctor` — set up or repair a project's qoq files

Brings a project to what this skill expects: `.gitignore`,
`.claude/settings.json`, `.claude/rules/` and `.qoq/`, and removes the agent
copies older versions wrote. It runs on the main
thread with no agent, and needs no `qoq:check` script or config to start.

Every run does every step again. A healthy project ends with no changes and no
questions.

**Nothing is written before the user has seen it, and nothing is committed.**
The whole run stays in the working tree, so it reads as one diff.

## 1. Before anything

No `qoq.config.*` and no `init` running → offer [`qoq init`](init.md), which
ends by running this. A decline carries on here.

`git status --porcelain`. A dirty tree mixes the user's work into that diff:
say so and ask whether to carry on.

## 2. Files

```bash
node <skill>/scripts/doctor.mjs check --project <dir>
```

It writes nothing. Show its `agents`, `moves`, `gitignore` and `settings` lines and the
rules it would copy, even when the user approved everything in advance, then
ask once. On yes, run the same line with `apply`,
which also copies the missing example rules.

Each line ending in `Ask the user.` is a separate question, because `apply`
leaves those alone:

- **an entry in `plans/` that isn't a qoq plan:** move it by hand only on a yes.
  A single-file plan is the old layout: offer `qoq plan` to rewrite it.
- **`kept (edited here)` under `agents`:** no question. Tell the user it
  duplicates the plugin's agent, and that deleting it is theirs to do.
- **source and destination both exist:** show both and ask which to keep.

`.qoq` is ignored as a whole, so plans are not committed. An old plan folder that
git tracked shows as deleted after the move: tell the user.

## 3. Rules

`apply` copied what was missing. Read the rest from the `rules` section; the
example each is compared with is in the `examples:` directory.

| Status      | Do                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------ |
| `current`   | nothing, whatever the user changed in it                                                   |
| `changed`   | compare with the example, propose what to adopt, ask. Then write the new footer either way |
| `no footer` | the same, for a rule the project wrote under this name                                     |

The footer is the line `check` prints beside the rule. Writing it after a "no"
records that the user has seen this version, so it isn't asked again. A local
edit is the user's: never revert it to match the example.

**TS prefixes**, when `qoq-code-ts.md` was just copied or is `changed` and the
project has TypeScript: grep how interfaces, type aliases and enums are named
today, then ask for `IName`/`TName`/`EName` or no prefixes, recommending what
the code does. Edit the rule to the answer. It covers new code: rename nothing.

**The project's own rules** (`merge candidate`): read each. Where one covers the
same ground as a `qoq-*.md` rule, propose the merged text and the deletion of the
original together, and delete only on a yes. Two rules that disagree are a
question with both lines quoted. A rule about something else stays as it is.

### `qoq-structure.md`

Draft it from, in order: the `structurelint` block in `qoq.config.*` or a
standalone structurelint config, the ESLint config (filename case, import
extensions), then the file tree where neither says. Cover where tests live and
how they are named, file and folder case, import style, and what a new package or
module must contain. Show the draft and write it on a yes. When it exists,
derive it again and ask about each difference.

### `qoq-scripts.md`

```markdown
# Project scripts

- test (full suite): `npm test`
- test (one file): `npm run test:one -- {file}`
- build: `npm run build`
- runner: vitest, globals off
```

Draft from `package.json`, the old `scripts.md` if there is one, and the
`discovery record` path `check` prints. SKILL.md's Project commands rules hold:
the project's own script verbatim, no `npx`, and a command that can't be found is
a question. Offer the `qoq:check` and `qoq:fix` scripts if `package.json` lacks
them. Confirm the draft before writing; re-check it the same way on later runs.

## 4. Test suffixes

```bash
git ls-files '*.test.*' '*.spec.*'
```

Judge unit specs and Playwright specs (under `e2e/` or Playwright's `testDir`)
separately. If one group uses both suffixes, offer to rename to its majority one;
ask which on a tie. On a yes:

1. run the suite and keep the result;
2. `git mv` each file, with its snapshot in `__snapshots__/`;
3. update the globs and names that point at them (runner config, `qoq.config.*`,
   the rules' `paths:`);
4. run the suite again. It must match the first run, or revert the rename and
   report why.

## 5. Report

What changed, what the user declined, what is left for them, and that nothing is
committed. If `package.json` has `qoq:check`, run the gate first in cli.yaml's
`check` form, the hook blocks the script itself, and report the result without
fixing anything.
