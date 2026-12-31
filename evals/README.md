# qoq skill evals

`qoq-evals.json` is the skill-creator eval set. Each eval has a `prompt`, an
`expected_output`, `assertions` and `files`. Some also have a `setup` and a
`target`.

## Creating, editing and running evals

Use the `ladamczyk-skill-creator` skill
([ladamczyk-it/skills](https://github.com/ladamczyk-it/skills)). It runs the
native skill-creator and owns the process: edit a similar eval before adding one,
pick what to rerun, accept a result. This file holds what is specific to this repo:

- Evals are in `qoq-evals.json`, `qoq-fullstack-evals.json` and
  `qoq-trigger-evals.json`. Workspace: `../qoq-workspace/`.
- `name` starts with the reference or agent it tests, without `qoq-`
  (`execute-…`, `test-reviewer-…`), or with `skill-` for what `SKILL.md` itself
  decides. A test checks it. To list one command's evals:

  ```bash
  jq -r '.evals[] | "\(.id) \(.name): \(.expected_output[:200])"' evals/qoq-evals.json | grep ' execute-'
  ```

- Set `target` on every new eval, and add its fixture if there is none.
- `npm run evals:status` lists the evals that need a run: never run, edited since
  the accepted run, or flagged with `rerun`. Changing `name` or `target` doesn't
  count as an edit, and a changed fixture file isn't noticed. The accepted ones
  are sorted by skill commits since, which is a hint, not a reason to rerun.
- `npm run evals:record` stores an accepted run. Commit the skill and the eval
  first, so the recorded commit is what ran:

  ```bash
  npm run evals:record -- qoq/35 --model sonnet --grading <run>/grading.json
  ```

  Pass `--grading` once per run of the same eval. It refuses a failure the
  accepted run doesn't list, unless `--accept "<the user's reason>"` is given.
  The trigger set is `qoq-trigger/all` and takes the output of `run_eval.py`.

- In `runs.json`, entries with a `pr`, a `score` that isn't a ratio or
  `"failed": null` were filled in on 2026-12-26 from pull requests and commits.
  With `null`, every failure of the next run counts as new.

## Trigger set

`qoq-trigger-evals.json` holds queries that should and shouldn't load the skill,
in skill-creator's trigger format. It needs no fixture.

## Targets

- **`fixture-repo`** — `fixtures/repo/`, a small TypeScript service. Its default
  state:
  - exactly three findings, all in `src/lint/slugify.ts`: Prettier, ESLint
    `no-unused-vars`, and a Knip unused export, `titleCase`;
  - a green build and suite (no specs yet);
  - a complete `.claude/rules/qoq-scripts.md` and `stats: false`;
  - one approved plan, `.qoq/plans/2026-08-20-ratelimit/` (`index.md` plus
    `m1-fixed-window-rate-limiting.md`);
  - a spec at `docs/api-keys.md`.
- **`this-repo`** — the qoq monorepo itself, in a throwaway worktree
  (`git worktree add`).
- **`agent`** — no repo: the prompt dispatches one agent directly against
  `fixtures/<agent>/`.
- An eval with no `target` has no fixture yet; its prompt describes a state
  nothing reproduces.

## Preparing `fixture-repo`

Run this once per run, in a fresh scratch directory, before the session starts:

```bash
cp -r <repo>/evals/fixtures/repo <scratch> && cd <scratch>
git init -q -b master && npm install --legacy-peer-deps
# apply the eval's `setup`, if it has one
git add -A && git commit -qm fixture
```

Then open the session in `<scratch>` with the `qoq` plugin installed from this
checkout, so the agents are registered, and send the prompt. Eval 19 instead
copies `skills/qoq` to `.claude/skills/qoq` with the plugin off. The branch is `master` on purpose: the `execute`
evals assert that the run asks before working on the default branch.

`fixtures/repo-states/` holds later states that a `setup` copies in, for example
ticket 1.1 already delivered.
