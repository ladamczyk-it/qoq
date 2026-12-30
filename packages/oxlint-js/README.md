# @ladamczyk/qoq-oxlint-js

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-oxlint-js?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-oxlint-js?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-oxlint-js?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-oxlint-js?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Oxlint JavaScript base layer for QoQ (core + import + sonarjs via jsPlugins)

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-js'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-js';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-js`](../eslint-v9-js) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-js))
- **ESLint compatibility, everything this preset includes:** **97.5%** (231 / 237 rules: 101 native, 130 `jsPlugins`, 6 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`
- **JS plugin (alpha in oxlint):** `eslint-plugin-sonarjs`

## Notes

- `eslint-config-prettier` is not needed: oxlint has no formatting rules conflicting with Prettier/oxfmt.
- 45 of the 151 `sonarjs/*` rules enabled across QoQ layers touch `parserServices` / `typeChecker` and may degrade or no-op under `jsPlugins` (no TS type checker is passed to JS plugins): `anchor-precedence`, `argument-type`, `array-callback-without-return`, `bitwise-operators`, `concise-regex`, `constructor-for-side-effects`, `different-types-comparison`, `duplicates-in-character-class`, `empty-string-repetition`, `existing-groups`, `function-return-type`, `in-operator-type-error`, `index-of-compare-to-positive-number`, `jsx-no-leaked-render`, `new-operator-misuse`, `no-array-delete`, `no-associative-arrays`, `no-async-constructor`, `no-collection-size-mischeck`, `no-empty-after-reluctant`, `no-empty-alternatives`, `no-empty-group`, `no-ignored-return`, `no-in-misuse`, `no-incompatible-assertion-types`, `no-selector-parameter`, `no-small-switch`, `no-try-promise`, `no-undefined-argument`, `no-useless-intersection`, `null-dereference`, `prefer-immediate-return`, `prefer-read-only-props`, `prefer-regexp-exec`, `reduce-initial-value`, `regex-complexity`, `single-char-in-character-classes`, `single-character-alternation`, `slow-regex`, `super-linear-regex`, `synchronous-exception-assertions`, `synchronous-suite-callback`, `unused-import`, `unused-named-groups`, `void-use`.

## Mapped / Renamed Rules

| ESLint Rule                           | Oxlint Rule                                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `import-x/default`                    | [`import/default`](https://oxc.rs/docs/guide/usage/linter/rules/import/default.html)                                       |
| `import-x/export`                     | [`import/export`](https://oxc.rs/docs/guide/usage/linter/rules/import/export.html)                                         |
| `import-x/named`                      | [`import/named`](https://oxc.rs/docs/guide/usage/linter/rules/import/named.html)                                           |
| `import-x/namespace`                  | [`import/namespace`](https://oxc.rs/docs/guide/usage/linter/rules/import/namespace.html)                                   |
| `import-x/no-cycle`                   | [`import/no-cycle`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-cycle.html)                                     |
| `import-x/no-duplicates`              | [`import/no-duplicates`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-duplicates.html)                           |
| `import-x/no-empty-named-blocks`      | [`import/no-empty-named-blocks`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-empty-named-blocks.html)           |
| `import-x/no-mutable-exports`         | [`import/no-mutable-exports`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-mutable-exports.html)                 |
| `import-x/no-named-as-default`        | [`import/no-named-as-default`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-named-as-default.html)               |
| `import-x/no-named-as-default-member` | [`import/no-named-as-default-member`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-named-as-default-member.html) |
| `import-x/no-named-default`           | [`import/no-named-default`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-named-default.html)                     |
| `import-x/no-self-import`             | [`import/no-self-import`](https://oxc.rs/docs/guide/usage/linter/rules/import/no-self-import.html)                         |

## Omitted Rules & Why

| ESLint Rule              | Why Omitted                                                                                     | Alternative                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `consistent-return`      | No non-type-aware native rule in oxlint 1.100.0 (only type-aware typescript/consistent-return). | Enabled in @ladamczyk/qoq-oxlint-ts; otherwise tsc noImplicitReturns. |
| `no-dupe-args`           | Not implemented in oxlint 1.100.0.                                                              | Strict mode / JS & TS parser syntax error.                            |
| `no-invalid-this`        | Not implemented in oxlint 1.100.0.                                                              | TS noImplicitThis in TS projects.                                     |
| `no-octal`               | Not implemented in oxlint 1.100.0.                                                              | Strict mode / ESM parser syntax error.                                |
| `import-x/no-unresolved` | Intentionally omitted by oxlint (no module-resolution rule).                                    | tsc / bundler resolution.                                             |
| `import-x/order`         | Not implemented in oxlint 1.100.0.                                                              | Optional future @ladamczyk/qoq-oxfmt sortImports.                     |
