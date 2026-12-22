---
sidebar_position: 8
sidebar_label: Migration Guides
title: Migration Guides (v3 to v8)
description: Step-by-step migration guides for upgrading QoQ from v7 to v8, plus historical guides for v6 to v7, v5 to v6, v4 to v5, and v3 to v4.
keywords:
  - qoq migration
  - qoq v8
  - upgrade qoq
  - oxfmt
  - oxlint
  - periodic tools
---

# Migration Guides

Upgrading across a major version? Start with the guide for your jump. Historical guides for older majors are kept below so multi-major upgrades stay straightforward.

## v7 to v8 {#v7-to-v8}

QoQ v8 is a major overhaul of the CLI runner, formatter, linter, and periodic dependency checks.

### Summary of breaking changes

| Area                                     | v7                                                      | v8                                                                                            |
| ---------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Format tool / flag / key / report        | `prettier` / `--skip-prettier` / `prettier-report.json` | `format` / `--skip-format` / `format-report.json`                                             |
| Default format engine                    | Prettier                                                | **`oxfmt`** (`format.engine: 'prettier'` to stay on Prettier)                                 |
| Lint tool / flag / key / report          | `eslint` / `--skip-eslint` / `eslint-report.json`       | `lint` / `--skip-lint` / `lint-report.json`                                                   |
| Default lint engine                      | ESLint                                                  | **`eslint`** (`lint.engine: 'oxlint'` to opt into Oxlint)                                     |
| Config paths                             | `configPaths.prettier`, `configPaths.eslint`            | `configPaths.format`, `configPaths.lint`                                                      |
| Periodic checks                          | `npm` tool, `npm.checkOutdatedEvery`, `--skip-npm`      | `periodic: { every, tools }`, `--skip-outdated`, `--skip-check-engine`, `--skip-check-target` |
| Stylelint                                | Bundled `stylelint-prettier`                            | Removed; `prettier/prettier` is now an unknown rule                                           |
| Knip execution                           | Spawned `knip` binary from `PATH`                       | In-process via `@ladamczyk/qoq-knip/api`                                                      |
| Concurrency                              | Sequential (default `--concurrency off`)                | Parallel worker pool & DAG scheduler (default `--concurrency auto`)                           |
| `@ladamczyk/qoq-prettier-with-json-sort` | Active                                                  | Deprecated (prints a warning; use `@ladamczyk/qoq-prettier`)                                  |
| `@ladamczyk/qoq-utils`                   | Exported `objectMergeRight`, `TObjectType`              | Removed                                                                                       |

> **Watch the engine defaults:** `format.engine` defaults to **`oxfmt`**, whereas `lint.engine` defaults to **`eslint`** (because the Oxlint React presets still omit 37 ESLint rules: 31 React rules plus 6 base omissions). If you upgrade without setting `format: { engine: 'prettier' }`, QoQ switches formatting from Prettier to `oxfmt` immediately.

### Step 1: Update `qoq.config.js` / `qoq.config.ts`

Before (v7):

```js
export default {
  configPaths: {
    prettier: '/.prettierrc',
    eslint: '/eslint.config.js',
    stylelint: '/stylelint.config.js',
  },
  npm: {
    checkOutdatedEvery: 1,
  },
  prettier: {
    sources: ['.'],
  },
  eslint: [
    {
      template: 'qoq-eslint-v9-ts',
      files: ['src/**/*.ts'],
      ignores: ['**/*.spec.ts'],
    },
  ],
};
```

After (v8 — staying on Prettier and ESLint):

```js
export default {
  configPaths: {
    format: '/.prettierrc',
    lint: '/eslint.config.js',
    stylelint: '/stylelint.config.js',
  },
  periodic: {
    every: 1,
    tools: ['outdated'],
  },
  format: {
    engine: 'prettier',
    sources: ['.'],
  },
  lint: {
    engine: 'eslint', // optional; default is 'eslint'
    configs: [
      {
        template: 'qoq-eslint-v9-ts',
        files: ['src/**/*.ts'],
        ignores: ['**/*.spec.ts'],
      },
    ],
  },
};
```

### Step 2: Update CLI scripts and hooks

Replace removed tool names and skip flags in `package.json`, CI workflows, and lint-staged configs:

- `qoq prettier` → `qoq format`
- `--skip-prettier` → `--skip-format`
- `qoq eslint` → `qoq lint`
- `--skip-eslint` → `--skip-lint`
- `qoq npm` → `qoq outdated`
- `--skip-npm` → `--skip-outdated`

All three removed flags (`--skip-npm`, `--skip-prettier`, `--skip-eslint`) exit `2` with a pointer to the replacement.

### Step 3: Optionally adopt `oxfmt` and/or `oxlint`

#### Switching to `oxfmt` (default)

```bash
npm i -D @ladamczyk/qoq-oxfmt oxfmt@0.84.0
```

Create `oxfmt.config.ts` (matching your `package.json` `"type"`):

```ts
// ESM ("type": "module")
import config from '@ladamczyk/qoq-oxfmt';
export default config;
```

```ts
// CommonJS ("type": "commonjs")
const config = require('@ladamczyk/qoq-oxfmt');
module.exports = config;
```

Then remove `engine: 'prettier'` (or set `engine: 'oxfmt'`) in `qoq.config.*`. Caveats for `oxfmt`'s JS API: `.editorconfig` and `.jsonc` configs are not read, and non-empty `associations` fails in `oxfmt@0.84.0`.

#### Switching to `oxlint`

```bash
npm i -D @ladamczyk/qoq-oxlint-ts @ladamczyk/qoq-oxlint-ts-vitest oxlint@1.99.0
# Presets are named like the ESLint ones: qoq-eslint-v9-ts-react becomes qoq-oxlint-ts-react
```

Update `qoq.config.*`:

```js
{
  lint: {
    engine: 'oxlint',
    configs: [
      { template: 'qoq-oxlint-ts', files: ['src/**/*.{js,ts}'], ignores: ['**/*.spec.*'] },
      { template: 'qoq-oxlint-ts-vitest', files: ['src/**/*.spec.ts'] },
    ],
  },
}
```

Create `oxlint.config.ts` re-exporting `@ladamczyk/qoq-cli/bin/oxlint.config.mjs` (ESM) or `.cjs` (CommonJS).

Oxlint compatibility with QoQ's ESLint presets is tracked by `npm run oxlint:parity` (**426/466 rules, 91.4%** at `oxlint@1.99.0`; per preset, inherited rules included: `js` 97.5%, `ts` 97.9%, `js-react` 88.3%, `ts-react` 89.8%, test presets 97.8% to 98.0%). Also note:

- `OxlintExecutor` spawns the `oxlint` binary without a cache and skips `--fix` when `--json` is passed.
- Under `lint.engine: 'oxlint'`, `@ladamczyk/justify-disable` (v1.1.0+) checks both `oxlint-disable` and `eslint-disable` comments (because generated Oxlint configs set `respectEslintDisableDirectives: true`).

#### Upgrading from the v8.0.0 Oxlint layers {#oxlint-layers}

v8.0.0 shipped `qoq-oxlint-react`, `-jest`, `-vitest` and `-rtl` as separate layers to combine with `qoq-oxlint-js` and `qoq-oxlint-ts`; most failed on their own because only `qoq-oxlint-js` loaded the `sonarjs` plugin. Presets named like the ESLint ones replace them in v8.1.0, and a run that finds an old name exits `2` and lists the replacements:

| Old template        | Use instead                                                      |
| ------------------- | ---------------------------------------------------------------- |
| `qoq-oxlint-react`  | `qoq-oxlint-js-react` or `qoq-oxlint-ts-react`                   |
| `qoq-oxlint-jest`   | `qoq-oxlint-js-jest` or `qoq-oxlint-ts-jest`                     |
| `qoq-oxlint-vitest` | `qoq-oxlint-js-vitest` or `qoq-oxlint-ts-vitest`                 |
| `qoq-oxlint-rtl`    | `qoq-oxlint-{js,ts}-jest-rtl` or `qoq-oxlint-{js,ts}-vitest-rtl` |

Install the new package, rename the `template`, and drop the `qoq-oxlint-js` and `qoq-oxlint-ts` entries that covered the same files. Full-preset parity scores read higher than v8.0.0's isolated React score (`61.3%`, 49/80) because inherited JS/TS rules are now in the denominator; the same 31 React rules remain omitted (37 total with base omissions). Overall parity moved from `427/466` to `426/466` (`91.4%`) because `sonarjs/no-incompatible-assertion-types` requires type information not passed to JS plugins and is now marked omitted in the test presets.

### Step 4: Update Stylelint, Knip, periodic tools, and utils

- **Stylelint & optional tools:** remove any `prettier/prettier` rule overrides from `stylelint.config.*` or `qoq.config.*`. Stylelint, Structurelint, Skillslint, and Justify-disable are also omitted from runs unless their config block is present in `qoq.config.*` (or named directly).
- **Knip:** ensure `@ladamczyk/qoq-knip` is updated to v8 (exports `./api`). QoQ no longer falls back to a globally or locally resolved `knip` binary on `PATH`.
- **Periodic tools:** `outdated`, `check-engine`, and `check-target` only run on full runs when listed in `periodic.tools` (default cadence: 14 days). Install optional peers (`@ladamczyk/check-engine`, `@ladamczyk/check-target`) if you enable them.
- **Parallel runs & logs:** `--concurrency` now defaults to `auto`. Interactive TTY runs show a live accordion UI. Every run saves full per-tool output under `bin/`, readable via `qoq logs [tool]`.
- **Prettier JSON sort:** migrate from deprecated `@ladamczyk/qoq-prettier-with-json-sort` to `@ladamczyk/qoq-prettier`.
- **`@ladamczyk/qoq-utils`:** replace removed `objectMergeRight` / `TObjectType` imports with your own helper or object spread.
- **`qoq` skill:** update the `qoq` plugin alongside CLI v8 so the skill and CLI match (`format-report.json`, `lint-report.json`, `outdated-report.json`).

### Quick error-message lookup

| Error message                                                                | Fix                                                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `` `prettier` was renamed: use `format: { engine: 'prettier', sources }`. `` | Rename `prettier` key to `format`                                   |
| `` `configPaths.prettier` was renamed to `configPaths.format`. ``            | Rename `configPaths.prettier` to `configPaths.format`               |
| `` `--skip-prettier` was removed: use `--skip-format`. ``                    | Replace flag with `--skip-format`                                   |
| `` `eslint` was renamed: use `lint: { engine: 'eslint', configs }`. ``       | Rename `eslint` key to `lint`                                       |
| `` `configPaths.eslint` was renamed to `configPaths.lint`. ``                | Rename `configPaths.eslint` to `configPaths.lint`                   |
| `` `--skip-eslint` was removed: use `--skip-lint`. ``                        | Replace flag with `--skip-lint`                                     |
| `` `npm` was removed: use `periodic: { tools: ['outdated'], every }`. ``     | Replace `npm` block with `periodic: { tools: ['outdated'], every }` |
| `` `--skip-npm` was removed: use `--skip-outdated`. ``                       | Replace flag with `--skip-outdated`                                 |
| `Unknown tool "npm"`                                                         | Run `qoq outdated` or add `'outdated'` to `periodic.tools`          |
| `` `qoq-oxlint-react` was replaced: use ... ``                               | Replace with `qoq-oxlint-js-react` or `qoq-oxlint-ts-react`         |
| `` `qoq-oxlint-jest` was replaced: use ... ``                                | Replace with `qoq-oxlint-js-jest` or `qoq-oxlint-ts-jest`           |
| `` `qoq-oxlint-vitest` was replaced: use ... ``                              | Replace with `qoq-oxlint-js-vitest` or `qoq-oxlint-ts-vitest`       |
| `` `qoq-oxlint-rtl` was replaced: use ... ``                                 | Replace with `qoq-oxlint-{js,ts}-{jest,vitest}-rtl`                 |

---

## v6 to v7 {#v6-to-v7}

- **Breaking (`qoq` skill):** plans are now directories (`./plans/<plan>/`) with one file per milestone instead of single-file `plans/<name>.md` and `.completed.md` archives. `execute` and `replan` no longer read single-file plans — re-plan live work with `/qoq plan`.
- **Skill dependencies:** `qoq` now builds on [`mattpocock/skills`](https://github.com/mattpocock/skills) (`tdd`, `codebase-design`, `grilling`, `domain-modeling`, `writing-for-agents`, `code-review`) and [`ponytail`](https://github.com/DietrichGebert/ponytail). Install via the plugin marketplace (`/plugin marketplace add ladamczyk-it/qoq`) to resolve dependencies automatically, or install both manually if using `npx skills`.
- **Delivery checks:** `/qoq execute` runs `qoq-sheriff` and `qoq-reviewer` on every milestone by default.

---

## v5 to v6 {#v5-to-v6}

- **Breaking (ESLint presets):** every `@ladamczyk/qoq-eslint-v9-*` preset exports a `configs` object of flat-config arrays (`configs.base`, plus `configs.test` and `configs.strict` on `qoq-eslint-v9-ts`) and its own delta layer (`jsLayer`, `tsLayer`, `reactLayer`, …). The pre-merged `baseConfig`, `testConfig`, and `strictConfig` exports were removed.
- **Upgrade custom ESLint configs:**

  ```js
  // Before (v5)
  import { baseConfig } from '@ladamczyk/qoq-eslint-v9-ts-react';
  export default [{ ...baseConfig, files: ['src/**/*.{ts,tsx}'] }];

  // After (v6+)
  import { configs } from '@ladamczyk/qoq-eslint-v9-ts-react';
  import { defineConfig } from 'eslint/config';
  export default defineConfig({
    files: ['src/**/*.{ts,tsx}'],
    extends: [configs.base],
  });
  ```

- **Breaking (custom templates):** CLI-generated ESLint configs compose templates with `defineConfig({ extends: [configs.base] })`. Custom templates exporting only `baseConfig` no longer work.
- **Breaking (RTL presets):** 21 upstream `testing-library/*` rules became active in the `*-rtl` presets — expect new findings on existing test suites.
- **Other changes:** opt-in usage stats (`stats: true | false`) added; `objectMergeRight` deprecated (removed in v8).

---

## v4 to v5 {#v4-to-v5}

- **Breaking (execution model):** ESLint, Prettier, Stylelint, and JSCPD switched from spawning CLIs to executing through their JavaScript APIs.
- **Removed package:** `@ladamczyk/qoq-eslint-v9-ts-react-structure` was removed; use Structurelint (added in v4.5) instead.
- **CI support:** `CI=true` skips the interactive wizard and adjusts output/rules appropriately.

---

## v3 to v4 {#v3-to-v4}

- **Breaking (package scope & repo):** all packages were renamed from `@saashub/qoq-*` to `@ladamczyk/qoq-*`, and the repository moved to `ladamczyk-it/qoq`.
- Update all `package.json` dependencies, `qoq.config.*` references, and config re-exports from `@saashub/qoq-*` to `@ladamczyk/qoq-*`.
