---
sidebar_position: 2
title: qoq CLI installation, Config Wizard, and CLI flags
sidebar_label: Installation
description: How to install the qoq CLI, run the Config Wizard interactively or via --dry-run/--answers, add the warmup hook, and use CLI flags.
keywords:
  - qoq installation
  - '@ladamczyk/qoq-cli'
  - qoq Config Wizard
  - qoq init dry-run
  - qoq CLI flags
  - AI quality gate
  - ESLint Prettier Knip in one CLI
---

# Install the QoQ CLI and run the Config Wizard

Install the CLI as a dev dependency:

```bash
npm install @ladamczyk/qoq-cli
```

Then run the **Config Wizard**, which interviews you about your project, installs the matching `@ladamczyk/qoq-*` presets (plus `@ladamczyk/structurelint` if you opt into structure linting, `@ladamczyk/skillslint` if you opt into agent-skills linting, and `@ladamczyk/justify-disable` if you set lint-disable justification to `warn` or `error`), adds missing `qoq:check` and `qoq:fix` scripts to `package.json`, and generates the config files for you:

```bash
npx -y @ladamczyk/qoq-cli --init
```

The wizard creates three files in your project root, plus a fourth if you opt into Stylelint:

| File                                       | Purpose                                                                     |
| ------------------------------------------ | --------------------------------------------------------------------------- |
| `oxfmt.config.ts` (or `.prettierrc`)       | Enables IDE formatting from a pre-configured template (`oxfmt` by default). |
| `eslint.config.js` (or `oxlint.config.ts`) | Connects the CLI-generated linter config to your IDE (`eslint` by default). |
| `stylelint.config.js`                      | Connects the CLI-generated Stylelint config to your IDE (Stylelint only).   |
| `qoq.config.js`                            | Configuration consumed by the CLI itself.                                   |

If no config file is found, the CLI will offer to create one whenever you run `--check` or `--fix`. When you opt into Structurelint, the wizard writes a starter `structure` layout that accepts any tree so the check passes out of the box until you tighten it.

## How can an agent or script run the Config Wizard non-interactively?

When no terminal is attached — such as inside [`/qoq init`](./skills/qoq/index.md#how-does-qoq-init-set-up-and-migrate-a-project) or a setup script — drive the wizard with `--dry-run` and `--answers <file>`:

```bash
npx -y @ladamczyk/qoq-cli --init --dry-run
```

```json
{
  "existingConfig": null,
  "questions": [{ "key": "srcPath", "type": "text", "default": "./src", "answer": "./src" }],
  "config": { "srcPath": "./src" },
  "packages": ["@ladamczyk/qoq-oxfmt", "oxfmt@0.84.0"],
  "writes": ["qoq.config.js", "oxfmt.config.ts", "eslint.config.js"]
}
```

- **`--init --dry-run [--answers <file>]`** prints a single JSON report (`existingConfig`, every wizard question with its `key`, `choices`, `default`, and resolved `answer`, the resulting `config`, missing `packages`, and `writes`) and writes nothing to disk. Re-run with `--answers <file>` as conditional answers unlock new questions until `error` is absent.
- **`--init --answers <file>`** validates the answers file (a JSON object keyed by each question's `key`) in a dry-run pass first, then writes the config and root files, adds missing `qoq:check` and `qoq:fix` scripts, installs packages, and runs `qoq --warmup`. It refuses with exit `2` if a `qoq.config.*` file already exists so hand-written keys and comments are never overwritten.

## Warmup hook

QoQ regenerates each tool's config on execution, so a freshly checked-out project (or one that hasn't run yet) may reference an ESLint config file that doesn't exist yet. Add a warmup step to your `package.json` to materialize it after install:

```json
{
  "scripts": {
    "postinstall": "qoq --warmup"
  }
}
```

This is intentionally **not** bundled into the package: `postinstall` scripts are a common supply-chain risk, and `pnpm` ignores them entirely.

## Manual configuration

If you prefer to wire things up yourself, create the three files by hand:

1. **`oxfmt.config.ts`** (default `oxfmt`) re-exporting `@ladamczyk/qoq-oxfmt`, or **`.prettierrc`** — your own config or `"@ladamczyk/qoq-prettier"` when using `format: { engine: 'prettier' }`.
2. **`eslint.config.js`** (default `eslint`) — re-export the CLI's generated config (or `oxlint.config.ts` re-exporting `@ladamczyk/qoq-cli/bin/oxlint.config.{mjs,cjs}` when using `lint: { engine: 'oxlint' }`):

   ```js
   // CommonJS
   const config = require('@ladamczyk/qoq-cli/bin/eslint.config.cjs');
   module.exports = config;
   ```

   ```js
   // ESM
   import config from '@ladamczyk/qoq-cli/bin/eslint.config.mjs';
   export default config;
   ```

3. **`stylelint.config.js`** (only if you enable the Stylelint check) — re-export the CLI's generated config the same way:

   ```js
   // CommonJS
   const config = require('@ladamczyk/qoq-cli/bin/stylelint.config.cjs');
   module.exports = config;
   ```

   ```js
   // ESM
   import config from '@ladamczyk/qoq-cli/bin/stylelint.config.mjs';
   export default config;
   ```

4. **`qoq.config.js`** — the CLI configuration object described in [Configuration](./configuration.md) (CommonJS or ESM).

Run `qoq -h` (or `qoq --help`) at any time for the full list of CLI options. A few worth knowing about:

- `qoq [...tools]` — restrict a run to specific tools (e.g. `qoq lint format`, or `qoq outdated`), on top of the usual `--check`/`--fix`.
- `qoq logs [tool]` — print a tool's full output from the last run, or list the saved logs.
- `qoq config --json` — print `qoq.config.*` as resolved JSON without prompting.
- `--json --output <path>` — write each tool's results as JSON reports (`format-report.json`, `lint-report.json`, …) into `<path>` (default: `.qoq/reports`). Everything QoQ writes into your project (reports, caches under `.qoq/cache/`, and skill state) stays under `./.qoq/`, which every QoQ tool ignores automatically.
- `--dry-run` / `--answers <file>` — with `--init`, inspect the wizard's questions and output as JSON or apply answers non-interactively without rewriting an existing config.
- `--concurrency <auto|off|n>` — run tools in parallel along their dependency graph (default `auto`).
- `--skip-<tool>` (e.g. `--skip-knip`, `--skip-format`, `--skip-lint`, `--skip-outdated`, `--skip-structurelint`) — drop a single tool from an otherwise full run, for both the default command and `qoq staged`. Removed flags `--skip-npm`, `--skip-prettier`, and `--skip-eslint` exit `2`.
- `qoq scan` — separate on-demand vulnerability scan of `package-lock.json`, never part of `--check`, `--fix` or `staged`. See [Scan](./configuration.md#scan).
- `--disable-cache` — bypass the per-tool caches (ESLint, Stylelint) and force a full re-run.
- `--production` — run tools in production mode (Knip excludes dev-only rules).
- `--config-hints` — print config suggestions (currently Knip's) alongside check results.
- `--silent` — suppress all QoQ console output. `CI=true` skips the wizard and tells tools they run in CI, keeping output enabled unless `--silent` is passed.

## How does QoQ display run output and unconfigured tools?

Each check run prints one row per active tool in the interactive accordion (TTY), the final run summary, and CI or piped output:

```bash
qoq --check
```

```text
✔ Format — done (0.4s)
✖ Lint — 2 errors, 0 warnings (1.2s)
✔ Outdated — 3 outdated (0.8s)

-------------------------

Total execution time: 1.9s · sum of tools 2.4s

Logs above show up to 20 lines per tool. Run "qoq logs <tool>" to inspect full output
```

- **Row colors:** green passed cleanly, red has findings or crashed, yellow passed with an advisory report (periodic tools such as `outdated`, `check-engine`, and `check-target` never fail a run), and gray was skipped. Set `NO_COLOR` to turn colors off.
- **Unconfigured optional tools stay hidden:** `stylelint`, `structurelint`, `skillslint`, and `justify-disable` run only when their config block is present in `qoq.config.*`. Without a block they get no row in a full run; they appear as `skipped: not configured` only when explicitly requested by name (for example, `qoq structurelint`).
- **Excerpts and full logs:** in an interactive terminal, each open row shows up to 20 lines — the last 20 lines for most tools, and the first 20 lines for `outdated` so its table header and root package stay visible. After the footer (`Total execution time` and `sum of tools`), a muted hint points to `qoq logs <tool>` for full output.
