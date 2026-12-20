---
sidebar_position: 1
sidebar_label: qoq-oxlint-js
title: '@ladamczyk/qoq-oxlint-js — Oxlint JavaScript Preset'
description: 'Oxlint JavaScript base layer (core + import + sonarjs via jsPlugins) with 97.5% ESLint rule parity at oxlint@1.98.0.'
---

# `@ladamczyk/qoq-oxlint-js`

Oxlint JavaScript base layer for QoQ (core + `import` + `sonarjs` via `jsPlugins`).

## Parity baseline

- **Analyzed Oxlint version:** [`oxlint@1.98.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.98.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.98.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint preset:** [`@ladamczyk/qoq-eslint-v9-js`](../presets/eslint-v9-js.mdx)
- **ESLint compatibility:** **97.5%** (231 / 237 rules: 101 native, 130 `jsPlugins`, 6 omitted)
- **JS plugin (alpha in oxlint):** `eslint-plugin-sonarjs`
- **Drift check:** `npm run oxlint:parity`

## Install and configure

```bash
npm i -D @ladamczyk/qoq-oxlint-js oxlint@1.98.0
```

```js
// qoq.config.js
export default {
  lint: {
    engine: 'oxlint',
    configs: [
      {
        template: 'qoq-oxlint-js',
        files: ['src/**/*.js'],
        ignores: ['**/*.spec.js'],
      },
    ],
  },
};
```

## Notes

- `eslint-config-prettier` is not needed: Oxlint has no formatting rules conflicting with Prettier or Oxfmt.
- 45 of the 151 `sonarjs/*` rules enabled across QoQ layers touch `parserServices` / `typeChecker` and may degrade or no-op under `jsPlugins` (no TS type checker is passed to JS plugins). See [`packages/oxlint-js/README.md`](https://github.com/ladamczyk-it/qoq/blob/master/packages/oxlint-js/README.md) for the full list.

## Mapped / renamed rules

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

## Omitted rules

| ESLint Rule              | Why omitted                                                                                        | Alternative                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `consistent-return`      | No non-type-aware native rule in `oxlint@1.98.0` (only type-aware `typescript/consistent-return`). | Enabled in `@ladamczyk/qoq-oxlint-ts`; otherwise `tsc` `noImplicitReturns`. |
| `no-dupe-args`           | Not implemented in `oxlint@1.98.0`.                                                                | Strict mode / JS & TS parser syntax error.                                  |
| `no-invalid-this`        | Not implemented in `oxlint@1.98.0`.                                                                | TS `noImplicitThis` in TS projects.                                         |
| `no-octal`               | Not implemented in `oxlint@1.98.0`.                                                                | Strict mode / ESM parser syntax error.                                      |
| `import-x/no-unresolved` | Intentionally omitted by oxlint (no module-resolution rule).                                       | `tsc` / bundler resolution.                                                 |
| `import-x/order`         | Not implemented in `oxlint@1.98.0`.                                                                | Optional future `@ladamczyk/qoq-oxfmt` `sortImports`.                       |
