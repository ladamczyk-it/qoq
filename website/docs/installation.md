---
sidebar_position: 2
title: Install the QoQ CLI and Run the Config Wizard
sidebar_label: Installation
description: Install the qoq CLI as a dev dependency, run the Config Wizard to pick presets and generate config files, and add the warmup hook for fresh checkouts.
---

# Installation

Install the CLI as a dev dependency:

```bash
npm install @ladamczyk/qoq-cli
```

Then run the **Config Wizard**, which interviews you about your project, installs the matching `@ladamczyk/qoq-*` presets (plus `@ladamczyk/structurelint` if you opt into structure linting, `@ladamczyk/skillslint` if you opt into agent-skills linting, and `@ladamczyk/justify-disable` if you set lint-disable justification to `warn` or `error`), and generates the config files for you:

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

If no config file is found, the CLI will offer to create one whenever you run `--check` or `--fix`.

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
- `--json --output <path>` — write each tool's results as JSON reports (`format-report.json`, `lint-report.json`, …) instead of (or alongside) console output.
- `--concurrency <auto|off|n>` — run tools in parallel along their dependency graph (default `auto`).
- `--skip-<tool>` (e.g. `--skip-knip`, `--skip-format`, `--skip-lint`, `--skip-outdated`, `--skip-structurelint`) — drop a single tool from an otherwise full run, for both the default command and `qoq staged`. Removed flags `--skip-npm`, `--skip-prettier`, and `--skip-eslint` exit `2`.
- `qoq scan` — separate on-demand vulnerability scan of `package-lock.json`, never part of `--check`, `--fix` or `staged`. See [Scan](./configuration.md#scan).
- `--disable-cache` — bypass the per-tool caches (ESLint, Stylelint) and force a full re-run.
- `--production` — run tools in production mode (Knip excludes dev-only rules).
- `--config-hints` — print config suggestions (currently Knip's) alongside check results.
- `--silent` — suppress all QoQ console output. `CI=true` skips the wizard and tells tools they run in CI, keeping output enabled unless `--silent` is passed.
