# `qoq init` — set a project up, then run `doctor`

Creates or updates `qoq.config.*`, moves the project's existing tool setup into
it, gets the check to a verdict, then runs [doctor.md](doctor.md). It runs on the
main thread; the one agent is `qoq-migrator`.

**Nothing is written before the user has approved the proposal, and nothing is
committed.** The whole run stays in the working tree, so it reads as one diff.

## 1. Before anything

- `git status --porcelain`. Setup overwrites config files and the old ones are
  read back from `HEAD`, so a dirty tree stops here: ask the user to commit or
  set the changes aside first. `.claude/agents/` and `.qoq/` don't count: this
  run's own Entry writes them.
- No `@ladamczyk/qoq-cli` in `package.json` → offer
  `npm install -D @ladamczyk/qoq-cli`. A decline ends the command.

## 2. The questions

```bash
npx qoq --init --dry-run [--answers <file>]
```

It writes nothing and prints JSON: `existingConfig`, every question the wizard
asks (`key`, `choices`, `default`, `answer`), the resulting `config`,
`packages` to install and `writes`, the files setup would overwrite. **The CLI is
the only source of the questions.** Never ask one from memory, and never add one.
`Unknown option` means the CLI is too old: offer to upgrade it.

Root configs re-export files under the CLI's `bin/`, which `--warmup`
generates. One that doesn't resolve yet is not a broken setup.

**Over an existing config** the dry run's defaults are the wizard's, not the
project's current values. Change only what the user asked for and the optional
tools they accept. A tool with no block in `qoq.config` already runs on its
defaults: don't add one.

Inspect the repo and settle each question: source folders, workspaces,
`package.json` dependencies, existing tool configs, the real entry points. Put
the answers, keyed by `key`, in `.qoq/init/answers.json` and run again with
`--answers`, until no new question appears and `error` is absent: an answer can
open questions that weren't there.

- A project that already uses ESLint or Prettier keeps it. Say that Oxlint and
  Oxfmt are the faster option. Switching engine and config at once makes new
  findings hard to explain.
- `stats`: if Entry already has the user's answer, pass it. Never decide it.
- **Offer the whole gate.** The wizard leaves every optional tool off, so a
  repo scan alone proposes the smallest setup. Recommend on each one the
  questions can turn on, and say in a line what it catches:
  every periodic tool (`check-target` only with TypeScript and a browserslist
  config), Stylelint where there are stylesheets, Structurelint, Skillslint
  where the project has agent skills, and Justify-disable at `error`. The user
  drops what they don't want. A tool the user declines is not asked about again
  in this run. Over an existing config, offer the ones it lacks.

- **Structurelint needs a layout.** The wizard asks only for its root and
  writes a `structure` that accepts any tree. Draft a real one from the tree as
  it is and put it in the proposal. It replaces the starter in `qoq.config`
  after the write.

Anything else you would add to the config beyond the answers, a Knip ignore
included, is part of the proposal too, or a question later.

Show **one** proposal: a line per answer that matters with the evidence for it,
then the optional tools, the packages and the files that would be overwritten. Ask separately only
where there is no evidence or it conflicts.

## 3. Read the old setup

Setup overwrites it, so this comes first.

1. If the project has ESLint, keep what it enforces today, one sample file per
   kind (source, component, test):

   ```bash
   node <skill>/scripts/eslint-rules.mjs capture .qoq/init/rules-before.json <file>...
   ```

   If it can't resolve the old config, say that no rule comparison will be
   shown, and carry on.

2. If it has any lint, format, Stylelint, Knip, JSCPD or structure config,
   dispatch `qoq-migrator` with `mode: inventory`. It writes nothing and returns
   its questions. Ask them all with the proposal.

## 4. Write

With the user's yes:

- **No `existingConfig`:** `npx qoq --init --answers .qoq/init/answers.json`. It
  writes the config and root files, adds the `qoq:check` and `qoq:fix` scripts
  and installs the packages.
- **A config exists:** the CLI refuses to rewrite it, because that would drop
  hand-written keys and comments. Show the diff between it and the dry run's
  `config`, edit the file in place, install what `packages` lists, add the two
  scripts if missing, and create any root file `writes` names that is missing.

## 5. Migrate

Resume `qoq-migrator` with `mode: apply` and the answers. When it returns
`status: question`, ask the user and resume it with the answer, until it returns
`done`. **Every edit to `qoq.config` is followed by `npx qoq --warmup`**, by
whoever made it: the IDE reads the generated configs, not `qoq.config`.

With `rules-before.json`, capture the same files to `rules-after.json`, run
`eslint-rules.mjs diff`, and show the user what is newly enabled and what is
loosened.

## 6. Reach a verdict

Run the gate in cli.yaml's `check` form. **The config fits when it returns a
verdict** (exit 0 or 3) and no finding comes from a wrong path or ignore. Until
then, fix `qoq.config` (or resume the migrator), warm up, and check again. No
verdict after three rounds → report what it says and ask.

Code findings that remain are not setup's to fix. Offer, in this order:

**Autofix** (`npm run qoq:fix`), only when the scope is small. It rewrites source
files: say how many, and whether any change can alter behaviour. Formatting
cannot; lint fixes can. In doubt about either, ask.

**Suppression.** Run `node <skill>/scripts/suppress.mjs <reports> count` first.
The question to the user always has both of these: **every lint and Stylelint
rule with its file count**, and **both ways below, with why the first is
recommended**. They choose per rule:

- **File-level disable (recommend):**
  `suppress.mjs <reports> apply --reason "<why>" <tool>:<rule>...`. New and other
  files must still follow the rule.
- **Off in `qoq.config`:** the rule in the lint entry, under a
  `// @todo <why>` comment. Fewer files change, but the same problem can be
  written anywhere else from now on.

The other tools have only a config form, each line under a `// @todo`: Knip's
ignore lists, JSCPD's `threshold` at the current level, the failing entry of
`structurelint` or `justifyDisable`. Unformatted files have no suppression:
report them.

This is the one place a finding is silenced instead of fixed, and only what the
user approved here. It doesn't license it in any later command.

## 7. Clean up

List, then remove on a yes: config files that are now inside `qoq.config`, and
root dependencies an installed `@ladamczyk/qoq-*` package already brings.
`oxlint` and `oxfmt` stay, because qoq installs them itself at a pinned version.

A dependency or file that a script, hook, CI step or root config still uses is a
question of its own: name the user of it, and ask whether to point that at `qoq`
or keep the dependency.

Run the gate again.

## 8. `doctor`

Run [doctor.md](doctor.md) from section 2: the dirty tree is this run's own.
Delete `.qoq/init/`. Report once for both: what was set up, migrated, suppressed
and removed, the findings left (`/qoq fix`), and that nothing is committed.
