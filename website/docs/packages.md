---
sidebar_position: 4
sidebar_label: Packages
title: 'qoq packages: CLI, ESLint, Oxlint, Oxfmt, and analyzers'
description: 'Which @ladamczyk/qoq-* package to install: qoq CLI, ESLint v9 and Oxlint presets, Oxfmt, Prettier, Knip, JSCPD, Stylelint, and sibling tools.'
keywords:
  - qoq packages
  - '@ladamczyk/qoq-cli'
  - qoq ESLint v9 presets
  - qoq Oxlint presets
  - qoq-oxfmt
  - ESLint Prettier Knip in one CLI
---

# Packages

All packages live under the `@ladamczyk/*` namespace and are versioned together. Each public entry publishes a single bundled `.d.ts` declaration file (built with `rolldown-plugin-dts`) rather than the raw `tsc` output tree, so internal and test declarations are not shipped and deep imports into `lib/src` or `bin/src` paths do not resolve.

## `qoq-cli`

The command-line entry point. Handles formatting, linting, and testing of your JS/TS code by orchestrating every other package through the `--check`, `staged`, and `--fix` commands. Includes the Config Wizard, config handlers, and the executors that run each underlying tool. Monorepo-aware via `package.json` `workspaces`.

## `qoq-eslint-v9-*`

Opinionated [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) presets that bundle every plugin and setting needed for a given stack. Each exports both CommonJS and ESM and can be used as-is or as a base for your own rules.

Since **v6.0.0** every preset exports a `configs` object of ready-made flat-config **arrays** (`configs.base`, plus `configs.test` and `configs.strict` on `qoq-eslint-v9-ts`) instead of a pre-merged default export. Each preset also exports its own **delta layer** — `jsLayer`, `tsLayer`, `reactLayer`, `jestLayer`, … — which is what the stack presets compose with `defineConfig`, and what you compose yourself if you want a chain no shipped preset covers.

Every preset ships with a prebuilt [ESLint Config Inspector](https://github.com/eslint/config-inspector) so you can browse exactly which rules, plugins, and settings it enables — before you install it. Pick the variant that matches your language and test setup to open its dedicated page under [**ESLint Presets**](/docs/category/eslint-presets):

| Package                                  | Stack                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `@ladamczyk/qoq-eslint-v9-js`            | [JavaScript](./presets/eslint-v9-js.mdx)                                             |
| `@ladamczyk/qoq-eslint-v9-js-react`      | [JavaScript + React](./presets/eslint-v9-js-react.mdx)                               |
| `@ladamczyk/qoq-eslint-v9-js-jest`       | [JavaScript + Jest](./presets/eslint-v9-js-jest.mdx)                                 |
| `@ladamczyk/qoq-eslint-v9-js-jest-rtl`   | [JavaScript + Jest + React Testing Library](./presets/eslint-v9-js-jest-rtl.mdx)     |
| `@ladamczyk/qoq-eslint-v9-js-vitest`     | [JavaScript + Vitest](./presets/eslint-v9-js-vitest.mdx)                             |
| `@ladamczyk/qoq-eslint-v9-js-vitest-rtl` | [JavaScript + Vitest + React Testing Library](./presets/eslint-v9-js-vitest-rtl.mdx) |
| `@ladamczyk/qoq-eslint-v9-ts`            | [TypeScript](./presets/eslint-v9-ts.mdx)                                             |
| `@ladamczyk/qoq-eslint-v9-ts-react`      | [TypeScript + React](./presets/eslint-v9-ts-react.mdx)                               |
| `@ladamczyk/qoq-eslint-v9-ts-jest`       | [TypeScript + Jest](./presets/eslint-v9-ts-jest.mdx)                                 |
| `@ladamczyk/qoq-eslint-v9-ts-jest-rtl`   | [TypeScript + Jest + React Testing Library](./presets/eslint-v9-ts-jest-rtl.mdx)     |
| `@ladamczyk/qoq-eslint-v9-ts-vitest`     | [TypeScript + Vitest](./presets/eslint-v9-ts-vitest.mdx)                             |
| `@ladamczyk/qoq-eslint-v9-ts-vitest-rtl` | [TypeScript + Vitest + React Testing Library](./presets/eslint-v9-ts-vitest-rtl.mdx) |

Usage — extend the preset's array with `defineConfig` and scope it with your own `files`:

```js
// ESM
import { configs } from '@ladamczyk/qoq-eslint-v9-ts-react';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: ['src/**/*.{ts,tsx}'],
  extends: [configs.base],
});
```

`extends` keeps the preset's entries as separate config objects, so ESLint's own cascade merges them per file and your block always wins last — the pre-merged `baseConfig` spread of earlier versions silently dropped rule options along the way. Upgrading from v5: replace `...baseConfig` with `extends: [configs.base]`.

## `qoq-oxfmt`

Default formatter preset (since v8.0.0) backed by `oxfmt@0.85.0`. Re-export it from `oxfmt.config.ts`.

## `qoq-oxlint-*`

Opt-in [Oxlint](https://oxc.rs/docs/guide/usage/linter) presets, one per `qoq-eslint-v9-*` preset and named the same, pinned to `oxlint@1.100.0`. Each score compares a preset with everything its ESLint counterpart enables, inherited rules included, and `npm run oxlint:parity` checks it. Across all presets, Oxlint covers 426/466 rules (**91.4%**). Browse them under [**Oxlint Presets**](/docs/category/oxlint-presets):

| Package                               | Stack                                                                             | ESLint parity   |
| ------------------------------------- | --------------------------------------------------------------------------------- | --------------- |
| `@ladamczyk/qoq-oxlint-js`            | [JavaScript](./oxlint-presets/oxlint-js.md)                                       | 97.5% (231/237) |
| `@ladamczyk/qoq-oxlint-js-react`      | [JavaScript + React](./oxlint-presets/oxlint-js-react.md)                         | 88.3% (279/316) |
| `@ladamczyk/qoq-oxlint-js-jest`       | [JavaScript + Jest](./oxlint-presets/oxlint-js-jest.md)                           | 97.8% (270/276) |
| `@ladamczyk/qoq-oxlint-js-jest-rtl`   | [JavaScript + Jest + Testing Library](./oxlint-presets/oxlint-js-jest-rtl.md)     | 98.0% (289/295) |
| `@ladamczyk/qoq-oxlint-js-vitest`     | [JavaScript + Vitest](./oxlint-presets/oxlint-js-vitest.md)                       | 97.8% (270/276) |
| `@ladamczyk/qoq-oxlint-js-vitest-rtl` | [JavaScript + Vitest + Testing Library](./oxlint-presets/oxlint-js-vitest-rtl.md) | 98.0% (289/295) |
| `@ladamczyk/qoq-oxlint-ts`            | [TypeScript](./oxlint-presets/oxlint-ts.md)                                       | 97.9% (276/282) |
| `@ladamczyk/qoq-oxlint-ts-react`      | [TypeScript + React](./oxlint-presets/oxlint-ts-react.md)                         | 89.8% (324/361) |
| `@ladamczyk/qoq-oxlint-ts-jest`       | [TypeScript + Jest](./oxlint-presets/oxlint-ts-jest.md)                           | 97.8% (313/320) |
| `@ladamczyk/qoq-oxlint-ts-jest-rtl`   | [TypeScript + Jest + Testing Library](./oxlint-presets/oxlint-ts-jest-rtl.md)     | 97.9% (332/339) |
| `@ladamczyk/qoq-oxlint-ts-vitest`     | [TypeScript + Vitest](./oxlint-presets/oxlint-ts-vitest.md)                       | 97.8% (313/320) |
| `@ladamczyk/qoq-oxlint-ts-vitest-rtl` | [TypeScript + Vitest + Testing Library](./oxlint-presets/oxlint-ts-vitest-rtl.md) | 97.9% (332/339) |

v8.0.0 shipped `qoq-oxlint-react`, `-jest`, `-vitest` and `-rtl` as separate layers. These presets replace them: see [Upgrading from the v8.0.0 Oxlint layers](./migration.md#oxlint-layers).

## `qoq-prettier`

Base Prettier preset. Reference it directly in `.prettierrc` (`"@ladamczyk/qoq-prettier"`) or import `@ladamczyk/qoq-prettier/config` and spread it into your own config.

## `qoq-prettier-with-json-sort` _(deprecated)_

Deprecated in v8.0.0. Use `@ladamczyk/qoq-prettier` instead; runs using this package print a deprecation warning.

## `qoq-knip`

Opinionated Knip configuration for detecting unused files, exports, and dependencies. Exports `jsConfig`, `jsReactConfig`, `tsConfig`, and `tsReactConfig` in both CommonJS and ESM, plus the `./api` subpath used by `qoq-cli` v8 to run Knip in-process.

## `qoq-jscpd`

A ready-made copy-paste detection config. Point JSCPD at the shipped config file:

```bash
jscpd -c ./node_modules/@ladamczyk/qoq-jscpd/index.json
```

## `qoq-stylelint-css`

Stylelint config template for CSS. Since v8.0.0, `stylelint-prettier` is no longer bundled.

## `qoq-stylelint-scss`

Stylelint config template for SCSS. Since v8.0.0, `stylelint-prettier` is no longer bundled.

## `structurelint`

A standalone [file/folder structure linter](https://structurelint.adamczyk.ovh/), published as `@ladamczyk/structurelint` in its own repository with its own release cadence — it isn't versioned lockstep with the `qoq-*` packages above. The CLI's optional Structurelint check installs and drives it — enable it via a `structurelint` block in `qoq.config.js` (see [Configuration](./configuration.md#structurelint)).

## `skillslint`

A standalone [agent-skill linter](https://skillslint.adamczyk.ovh/), published as `@ladamczyk/skillslint` in its own repository with its own release cadence — like Structurelint, it isn't versioned lockstep with the `qoq-*` packages. The CLI's optional Skillslint check installs and drives it — enable it via a `skillslint` block in `qoq.config.js` (see [Configuration](./configuration.md#skillslint)).

## `justify-disable`

A standalone [lint-disable justification checker](https://justify-disable.adamczyk.ovh/), published as `@ladamczyk/justify-disable` in its own repository with its own release cadence — like Structurelint and Skillslint, it isn't versioned lockstep with the `qoq-*` packages. The CLI's optional Justify-disable check drives it as an optional peer, installed only when you set a `justifyDisable` block to `warn` or `error` in `qoq.config.js` (see [Configuration](./configuration.md#justify-disable)).

## `qoq-utils`

Shared internal helpers used across the QoQ packages. In v8.0.0, the previously deprecated `objectMergeRight` and `TObjectType` exports were removed.

## `check-engine`

A standalone [`engines.node` compatibility checker](https://check-engine.adamczyk.ovh/), published as `@ladamczyk/check-engine` in [its own repository](https://github.com/ladamczyk-it/check-engine) with its own release cadence — like Structurelint and Skillslint, it isn't versioned lockstep with the `qoq-*` packages.
