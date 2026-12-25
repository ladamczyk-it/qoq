# qoq skill evals

`qoq-evals.json` is the skill-creator eval set. Each eval has a `prompt`, an
`expected_output`, `assertions` and `files`. Some also have a `setup` and a
`target`.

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
git init -q -b master && npm install
# apply the eval's `setup`, if it has one
git add -A && git commit -qm fixture
```

Then open the session in `<scratch>` with the `qoq` plugin installed from this
checkout, so the agents are registered, and send the prompt. Eval 19 instead
copies `skills/qoq` to `.claude/skills/qoq` with the plugin off. The branch is `master` on purpose: the `execute`
evals assert that the run asks before working on the default branch.

`fixtures/repo-states/` holds later states that a `setup` copies in, for example
ticket 1.1 already delivered.
