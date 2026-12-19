# @ladamczyk/qoq-cli — Agent Context

`@ladamczyk/qoq-cli` orchestrates Prettier or oxfmt (format), ESLint, Knip, JSCPD, Stylelint, Structurelint, Skillslint, Justify-disable, and the periodic `outdated`, `check-engine` and `check-target` checks behind the commands below, plus an on-demand `scan`. It reads `qoq.config.js` from the consumer project root, generates tool-specific config files at runtime into its own `bin/` directory, and delegates to each tool.

## Commands

```bash
qoq --init              # interactive wizard — writes qoq.config.js, eslint.config.js, .prettierrc or oxfmt.config.ts (+ stylelint.config.js if Stylelint is enabled)
qoq --check             # full quality check (CI / pre-push)
qoq staged [files]      # check the given files only (pre-commit / lint-staged)
qoq --fix               # auto-fix across all tools
qoq [tools...]          # run only the named tools, e.g. `qoq eslint format`
qoq outdated            # run the periodic outdated check now, ignoring its period; leaves its lock untouched
qoq scan [flags]        # on-demand vulnerability scan of package-lock.json; never part of the checks
qoq logs [tool]         # print a tool's output from the last run, or list the logs
```

Check commands accept these flags (`scan` takes only `--json`, `--output`, `--timeout`, `--production`, `--graph`, `--silent`; see `docs/CONFIG.md#scan`):

| Flag                                                                                                                      | Effect                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--disable-cache`                                                                                                         | Skip caching for all tools                                                                                                                                                                                                                               |
| `--skip-{format,jscpd,knip,eslint,outdated,check-engine,check-target,stylelint,structurelint,skillslint,justify-disable}` | Skip individual tools                                                                                                                                                                                                                                    |
| `--concurrency <auto\|off\|n>`                                                                                            | Size of qoq's own tool worker pool. `auto` (default) is max(1, physical cores - 1) workers, read from sysfs on Linux and the logical CPU count elsewhere; `off` runs one tool at a time; `n` runs n workers. It doesn't change parallelism inside a tool |
| `--production`                                                                                                            | Run Knip in production mode                                                                                                                                                                                                                              |
| `--config-hints`                                                                                                          | Show Knip config hints (hidden by default)                                                                                                                                                                                                               |
| `--silent`                                                                                                                | Suppress QoQ output                                                                                                                                                                                                                                      |
| `--warmup`                                                                                                                | Pre-generate config files without running tools                                                                                                                                                                                                          |
| `--json`                                                                                                                  | Write each tool's output to a JSON file in `--output`                                                                                                                                                                                                    |
| `--output <path>`                                                                                                         | Directory for JSON reports (default: `bin/report`); requires `--json`                                                                                                                                                                                    |

Check commands exit `0` when clean, `1` on findings and `2` when a tool crashed. A crash doesn't stop the run: it still finishes and reports, and only the tools that depend on the crashed one are skipped. `2` wins over `1`. A crash of the Selfcheck (the config health check, not a tool) exits `2` too; its warnings never fail a run. `130` when an interactive run is aborted (`Ctrl+C`, SIGINT or SIGTERM). An invalid `--concurrency` value also exits `2`, before anything runs.

Add `"postinstall": "qoq --warmup"` to the consumer's `package.json` so IDEs get valid ESLint/Stylelint configs immediately after `npm install`.

## Interactive view

A check run shows one row per tool when stdin and stdout are both TTYs and the run is not in CI, not `staged`, and not `--json`, `--silent` or `--warmup`. With `--json`, `--silent` or `--warmup`, nothing prints except `<Name> crashed: <reason>` on stderr; a piped, CI or `staged` run prints plain rows.

- `↑`/`↓` move the focus.
- `Enter` or `Space` opens the focused row. `1`–`9` toggle the row with that number; a row past 9 has no number, so reach it with the arrows.
- A row with findings or a crash opens by itself when its tool finishes; close it and it stays closed. `a` opens every such row again and keeps the rows already open.
- An open row shows the tool's last 20 lines, fewer when the terminal is short. A tool that printed nothing shows `no output yet` while it is pending or running and `no output` once it has finished.
- When every tool has settled, every row opens in full (up to 20 lines each, even taller than the terminal; rows you closed open too), then the view closes by itself and prints the run summary, the footer and the `qoq logs <tool>` hint.
- `Ctrl+C` aborts: exit `130`, no summary, and the previous run's logs are kept.
- When the logs can't be written (a read-only or full disk), the run goes on without them: the summary prints, the exit code stays the tools' own, the `qoq logs <tool>` hint is left out, and `Could not save the run logs: <message>` goes to stderr after the summary. `--json` and `--silent` print nothing about it.
- `qoq logs <tool>` for a tool that printed nothing in the last run prints its row from the list and `<Name> printed nothing in the last run.`; a tool the last run doesn't list, or no last run, is still `No log for …` with exit `1`.

## Checks

**Default checks** run on every command unless explicitly skipped with the matching `--skip-*` flag:

- **Format** (`--skip-format`, engine Prettier or oxfmt), **JSCPD** (`--skip-jscpd`), **Knip** (`--skip-knip`), **ESLint** (`--skip-eslint`)

**Periodic tools** run only when listed in `periodic.tools`, on full runs at most once per `periodic.every` days (default 14, `0` = every run), in the first wave beside Knip (under `--fix`, only `outdated`; `check-engine` and `check-target` wait for `format`), and never on `staged`. `outdated` is `@ladamczyk/outdated`'s JS API (table of problems; under `--json` the schema v3 result is written verbatim to `outdated-report.json`). `check-engine` (`@ladamczyk/check-engine`'s `check()`; under `--json` its Report is written to `check-engine-report.json`) and `check-target` (`@ladamczyk/check-target`'s `analyzeTarget()`; under `--json` its result is written to `check-target-report.json`) are optional peers: install each one you enable, or that tool crashes with the install command and the run exits 2 once every other tool has finished. Advisory: a failed check is skipped and never fails the run. Skip one run with `--skip-outdated`, `--skip-check-engine` or `--skip-check-target`. See `docs/CONFIG.md#periodic-tools`.

**Optional checks** run only when their config block is present in `qoq.config.js`; omit the block to disable them, or skip for a single run with the matching `--skip-*` flag:

- **Stylelint** (`--skip-stylelint`) — backed by the compliant `@ladamczyk/qoq-stylelint-{css,scss}` templates; enabled via a `stylelint` block; without one it has no row at all, not even a skipped one
- **Structurelint** (`--skip-structurelint`) — validates project file/folder structure; backed by `@ladamczyk/structurelint`; enabled via a `structurelint` block
- **Skillslint** (`--skip-skillslint`) — lints Claude Code skill docs; backed by `@ladamczyk/skillslint`; enabled via a `skillslint` block
- **Justify-disable** (`--skip-justify-disable`) — checks that lint-disable comments carry a justification; backed by the optional peer `@ladamczyk/justify-disable`; enabled via a `justifyDisable` block with `severity` set to `warn` or `error`

## qoq.config.js schema

The config can be authored as `qoq.config.{js,ts,mjs,cjs}`. For a TypeScript
config, import the exported `QoqConfig` type and annotate with `satisfies` to get
autocomplete and type-checking while keeping the literal's inferred type:

```ts
import type { QoqConfig } from '@ladamczyk/qoq-cli';

export default {
  srcPath: './src',
} satisfies QoqConfig;
```

A `qoq.config.ts` is loaded natively by Node's type stripping (cosmiconfig 10) —
no temp file is written. Erasable syntax only: no `enum`, `namespace` or
parameter properties. Without `"type": "module"` in the project's
`package.json`, Node prints a `MODULE_TYPELESS_PACKAGE_JSON` warning.

All fields are optional except `format.engine`, which is required whenever `format` runs. Defaults apply to the rest when omitted. With no config file (CI, `staged`, or a declined wizard), a run where `format` would run exits 2. See `docs/CONFIG.md#prettier` for the stop messages and the upgrade from the `prettier` key.

```js
export default {
  srcPath: './src', // fallback path used by all tools

  // Overrides the CJS/ESM format otherwise auto-detected from package.json's
  // "type" field. Not offered by `qoq --init`; add it by hand if needed.
  configType: 'ESM', // or 'CJS'

  // Anonymous usage stats consent. Asked once — as the last question of
  // `qoq --init`, or on the first interactive run of a project that has a config
  // without this key — and written back here. When true, each run POSTs
  // `{ tool: 'qoq', options: [...] }` to https://stats.adamczyk.ovh — or, where
  // an outbound POST never leaves the network, fetches
  // https://adamczyk.ovh/img/stats/pixel.png with those same two values in its
  // query string. `options` holds only the value-less flags typed on that run (`--check`,
  // `--fix`, …). Never sent: code, file names, paths, config contents, findings,
  // project names, or anything identifying the user or machine.
  stats: false,

  // Consent for the qoq skill's retro, separate from `stats`. Asked once by the
  // skill, the first time an approved retro has a lesson to send. When true,
  // each approved planning or skill lesson POSTs `{ source, kind, version,
  // category, text }` to https://learning.adamczyk.ovh, with no pixel fallback.
  // Code lessons, code, paths and names are never sent. The CLI never reads it.
  learning: false,

  // `false` hides the qoq Claude Code skill hint printed at the end of an
  // interactive run, `qoq scan` and `qoq --init`. After findings it names the matching
  // command (`/qoq fix`, `/qoq refactor`, `/qoq bump`). It is never printed in CI,
  // `staged`, `--silent`/`--warmup`, piped output, under Claude Code
  // (CLAUDECODE), or once the skill is installed.
  hints: true,

  // Experimental opt-ins, off by default. Read by the qoq skill, not the CLI.
  future: {
    unstable_skill_docs: false, // `/qoq execute` documents each milestone, as with --docs
    unstable_skill_bump_with_scan: false, // `/qoq bump` plans from `qoq scan` too, as with --scan
    unstable_skill_diagrams: false, // `/qoq plan`, `replan`, `execute` draw Mermaid, as with --diagrams
    unstable_skill_plan_jira: false, // `/qoq plan --tool jira` and `/qoq execute --source jira` are allowed
    unstable_skill_plan_linear: false, // same for linear
    unstable_skill_plan_trello: false, // same for trello
    unstable_skill_agy_sheriff: false, // `/qoq sheriff` and `execute`'s sweeps run on agy, Claude as fallback, as with --agy
    unstable_skill_agy_review: false, // `/qoq review` and `execute`'s reviews: both axes on agy, as with --agy
    unstable_skill_agy_explore: false, // `/qoq plan`, `replan`: Explore on agy, as with --agy
    unstable_skill_agy_architect: false, // `/qoq plan`, `replan`: agy proposes, qoq-architect verifies, as with --agy
    unstable_skill_agy_transport: 'acp', // how agy is driven for the roles above: 'acp' (`agy acp`) or 'ipc' (bridge)
  },

  configPaths: {
    // override locations of generated IDE config files
    eslint: '/eslint.config.js',
    format: '/.prettierrc',
    stylelint: '/stylelint.config.js',
  },

  periodic: {
    every: 14, // days between periodic checks; 0 = every full run
    tools: ['outdated'], // opt-in: outdated, check-engine, check-target; absent or [] runs none
  },

  format: {
    engine: 'prettier', // required; 'prettier' or 'oxfmt'
    sources: ['./src'], // paths to format, default [srcPath]
  },

  jscpd: {
    threshold: 2, // max duplication % before failure
    format: [], // language formats (see jscpd docs)
    ignore: [],
  },

  knip: {
    entry: [], // defaults to src/{index,cli,main,root}.{ts,js,...}
    project: [], // defaults to src/**/*.{ts,js,...}
    ignore: [],
    ignoreDependencies: [], // '@ladamczyk/qoq-*' is always ignored by default
    ignoreBinaries: [],
    ignoreFiles: [],
    ignoreMembers: [],
    ignoreUnresolved: [],
    workspaces: {}, // extra Knip workspaces, verbatim, e.g. { website: {} } for a nested docs site
  },

  eslint: [
    {
      template: 'qoq-eslint-v9-ts', // extends configs.base from this template
      files: ['src/**/*.ts'],
      ignores: ['**/*.spec.ts'],
      rules: {}, // additional ESLint rules
    },
    {
      template: 'qoq-eslint-v9-ts-vitest',
      files: ['src/**/*.spec.ts'],
    },
  ],

  stylelint: {
    // omit entirely to disable
    template: 'qoq-stylelint-css', // or 'qoq-stylelint-scss'
    strict: false, // true = fail on warnings
  },

  structurelint: {
    // omit entirely to disable; validates project file/folder structure.
    // Mirrors structurelint's own config shape directly (no separate
    // `structure.config.*` file is read): `structure` is required to get
    // any validation; `structureRoot`, `rules`, `ignorePatterns` are optional.
    structureRoot: '.',
    structure: [{ name: 'src', children: [] }],
  },

  skillslint: {
    // omit entirely to disable; lints Claude Code skill docs
    path: './skills',
  },

  justifyDisable: {
    // omit entirely, or set severity to 'off', to disable; lints lint-disable comments
    severity: 'warn', // 'warn' | 'error' | 'off' (default)
  },
};
```

Available ESLint `template` values:
`@ladamczyk/qoq-eslint-v9-{js,ts,js-react,ts-react,js-jest,ts-jest,js-jest-rtl,ts-jest-rtl,js-vitest,ts-vitest,js-vitest-rtl,ts-vitest-rtl}`

## Generated files

QoQ writes tool configs into its own `bin/` at runtime — the consumer project only needs the three root files below. Format (CJS vs ESM) is auto-detected from package.json's `type` field, unless overridden by `configType` in `qoq.config.js`.

**Consumer project root files** (created by `qoq --init`, thin re-exports for IDE support):

- `eslint.config.js` — re-exports `@ladamczyk/qoq-cli/bin/eslint.config.{m,c}js`
- `stylelint.config.js` — re-exports `@ladamczyk/qoq-cli/bin/stylelint.config.{m,c}js`
- `.prettierrc` — points to a `@ladamczyk/qoq-prettier*` template (`@ladamczyk/qoq-prettier-with-json-sort` is deprecated: use `@ladamczyk/qoq-prettier`)
- `oxfmt.config.ts` — re-exports `@ladamczyk/qoq-oxfmt` (with `format.engine: 'oxfmt'`); `require`/`module.exports` under `"type": "commonjs"`, `import` under `"type": "module"`

**Runtime-generated inside `node_modules/@ladamczyk/qoq-cli/bin/`** (do not edit):

| File                                 | Notes                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslint.config.{m,c}js`              | One `defineConfig({ extends: [configs.base, …], …block })` per `eslint` entry: each template's `configs.base` is extended and scoped to that entry's `files`/`ignores`, with the entry's own keys applied last so they win; includes `.gitignore` patterns. Templates use `eslint-config-prettier` (not `eslint-plugin-prettier`), so Prettier never runs through ESLint's rule pipeline — it only runs as its own standalone check |
| `knip.config.{m,c}js`                | Monorepo-aware: maps `workspaces` into Knip's workspace config                                                                                                                                                                                                                                                                                                                                                                      |
| `stylelint.config.{m,c}js`           | Plain JSON config: the `stylelint` block verbatim, with the template package prepended to `extends` so stylelint's own cascade merges it (consumer rules win; plugins/overrides concatenate)                                                                                                                                                                                                                                        |
| `.<tool>-lock`                       | Timestamp file per periodic tool (`.outdated-lock`) that throttles it to `periodic.every` days                                                                                                                                                                                                                                                                                                                                      |
| `.<tool>cache`                       | Per-tool cache directories (cleared on `--warmup`)                                                                                                                                                                                                                                                                                                                                                                                  |
| `report/eslint-report.json`          | ESLint findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                   |
| `report/knip-report.json`            | Knip findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                     |
| `report/jscpd-report.json`           | JSCPD JSON output directory (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                       |
| `report/format-report.json`          | List of files with formatting issues (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                              |
| `report/stylelint-report.json`       | Stylelint findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                |
| `report/structurelint-report.json`   | Structurelint violations (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                          |
| `report/skillslint-report.json`      | Skillslint textlint problems + skill scores (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                       |
| `report/justify-disable-report.json` | Justify-disable findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                          |
| `logs/<tool>.log`                    | The tool's full output from the last run, readable text under `--json` too. Only for tools that printed something. Rewritten on every run except `--warmup` and runs aborted (`Ctrl+C`, SIGINT, SIGTERM), and wiped when the package is rebuilt or reinstalled                                                                                                                                                                      |
| `logs/last-run.json`                 | Time, exit code, durations and each tool's outcome. Rewritten on every run except `--warmup` and runs aborted (`Ctrl+C`, SIGINT, SIGTERM), and wiped when the package is rebuilt or reinstalled                                                                                                                                                                                                                                     |
