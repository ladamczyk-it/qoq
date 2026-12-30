# @ladamczyk/qoq-oxlint-ts

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-oxlint-ts?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-oxlint-ts?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-oxlint-ts?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-oxlint-ts?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Oxlint TypeScript preset for QoQ (JavaScript base + native and type-aware rules via oxlint-tsgolint)

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-oxlint-ts'` on a `lint.configs` entry in `qoq.config.js`. One entry per set of files is enough: the preset already holds every layer it builds on.

Without the CLI, extend `configs.base` in `oxlint.config.ts`:

```ts
import { configs } from '@ladamczyk/qoq-oxlint-ts';
import { defineConfig } from 'oxlint';

export default defineConfig({ extends: [configs.base] });
```

## Parity Baseline

- **Analyzed Oxlint version:** [`oxlint@1.100.0`](https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0) ([npm](https://www.npmjs.com/package/oxlint/v/1.100.0), [docs](https://oxc.rs/docs/guide/usage/linter))
- **Equivalent ESLint package(s):** [`@ladamczyk/qoq-eslint-v9-ts`](../eslint-v9-ts) ([npm](https://www.npmjs.com/package/@ladamczyk/qoq-eslint-v9-ts))
- **ESLint compatibility, everything this preset includes:** **97.9%** (276 / 282 rules: 147 native, 129 `jsPlugins`, 6 omitted)
- **Re-analyze drift after bumping oxlint:** `npm run oxlint:parity`

## Notes

- Includes [`@ladamczyk/qoq-oxlint-js`](../oxlint-js).
- Includes `oxlint-tsgolint@7.1.2000` directly as a dependency (no separate `qoq-oxlint-tsgo` package) and sets `options.typeAware: true` with `typeCheck: false`.
- In `oxlint.config.ts`, `options` is root-only; `OxlintExecutor` hoists `typeAware: true` automatically.

## Naming conventions (not enforced by Oxlint)

`@typescript-eslint/naming-convention` requires TypeScript type information (`getParserServices`) and has no native Oxlint rule. Follow these conventions in TS code:

- Interfaces: `I` + `PascalCase`
- Type aliases: `T` + `PascalCase`
- Enums: `E` + `PascalCase`, members in `UPPER_CASE`
- Classes: `PascalCase`
- Functions, methods, class properties: `camelCase` (`static` class properties: `UPPER_CASE`)
- Parameters: `camelCase` (leading `_` allowed)
- Variables: `camelCase`, `PascalCase`, or `UPPER_CASE`

## Mapped / Renamed Rules

| ESLint Rule                                              | Oxlint Rule                                                                                                                                          |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@typescript-eslint/await-thenable`                      | [`typescript/await-thenable`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/await-thenable.html)                                           |
| `@typescript-eslint/ban-ts-comment`                      | [`typescript/ban-ts-comment`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/ban-ts-comment.html)                                           |
| `@typescript-eslint/default-param-last`                  | [`eslint/default-param-last`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/default-param-last.html)                                           |
| `@typescript-eslint/explicit-module-boundary-types`      | [`typescript/explicit-module-boundary-types`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/explicit-module-boundary-types.html)           |
| `@typescript-eslint/no-array-constructor`                | [`eslint/no-array-constructor`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-array-constructor.html)                                       |
| `@typescript-eslint/no-array-delete`                     | [`typescript/no-array-delete`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-array-delete.html)                                         |
| `@typescript-eslint/no-base-to-string`                   | [`typescript/no-base-to-string`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-base-to-string.html)                                     |
| `@typescript-eslint/no-deprecated`                       | [`typescript/no-deprecated`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-deprecated.html)                                             |
| `@typescript-eslint/no-duplicate-enum-values`            | [`typescript/no-duplicate-enum-values`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-duplicate-enum-values.html)                       |
| `@typescript-eslint/no-duplicate-type-constituents`      | [`typescript/no-duplicate-type-constituents`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-duplicate-type-constituents.html)           |
| `@typescript-eslint/no-empty-function`                   | [`eslint/no-empty-function`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-empty-function.html)                                             |
| `@typescript-eslint/no-empty-object-type`                | [`typescript/no-empty-object-type`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-empty-object-type.html)                               |
| `@typescript-eslint/no-explicit-any`                     | [`typescript/no-explicit-any`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-explicit-any.html)                                         |
| `@typescript-eslint/no-extra-non-null-assertion`         | [`typescript/no-extra-non-null-assertion`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-extra-non-null-assertion.html)                 |
| `@typescript-eslint/no-floating-promises`                | [`typescript/no-floating-promises`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-floating-promises.html)                               |
| `@typescript-eslint/no-for-in-array`                     | [`typescript/no-for-in-array`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-for-in-array.html)                                         |
| `@typescript-eslint/no-implied-eval`                     | [`typescript/no-implied-eval`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-implied-eval.html)                                         |
| `@typescript-eslint/no-import-type-side-effects`         | [`typescript/no-import-type-side-effects`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-import-type-side-effects.html)                 |
| `@typescript-eslint/no-misused-new`                      | [`typescript/no-misused-new`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-misused-new.html)                                           |
| `@typescript-eslint/no-misused-promises`                 | [`typescript/no-misused-promises`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-misused-promises.html)                                 |
| `@typescript-eslint/no-namespace`                        | [`typescript/no-namespace`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-namespace.html)                                               |
| `@typescript-eslint/no-non-null-asserted-optional-chain` | [`typescript/no-non-null-asserted-optional-chain`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-non-null-asserted-optional-chain.html) |
| `@typescript-eslint/no-redundant-type-constituents`      | [`typescript/no-redundant-type-constituents`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-redundant-type-constituents.html)           |
| `@typescript-eslint/no-require-imports`                  | [`typescript/no-require-imports`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-require-imports.html)                                   |
| `@typescript-eslint/no-shadow`                           | [`eslint/no-shadow`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-shadow.html)                                                             |
| `@typescript-eslint/no-this-alias`                       | [`typescript/no-this-alias`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-this-alias.html)                                             |
| `@typescript-eslint/no-unnecessary-type-assertion`       | [`typescript/no-unnecessary-type-assertion`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unnecessary-type-assertion.html)             |
| `@typescript-eslint/no-unnecessary-type-constraint`      | [`typescript/no-unnecessary-type-constraint`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unnecessary-type-constraint.html)           |
| `@typescript-eslint/no-unsafe-argument`                  | [`typescript/no-unsafe-argument`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-argument.html)                                   |
| `@typescript-eslint/no-unsafe-call`                      | [`typescript/no-unsafe-call`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-call.html)                                           |
| `@typescript-eslint/no-unsafe-declaration-merging`       | [`typescript/no-unsafe-declaration-merging`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-declaration-merging.html)             |
| `@typescript-eslint/no-unsafe-enum-comparison`           | [`typescript/no-unsafe-enum-comparison`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-enum-comparison.html)                     |
| `@typescript-eslint/no-unsafe-function-type`             | [`typescript/no-unsafe-function-type`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-function-type.html)                         |
| `@typescript-eslint/no-unsafe-member-access`             | [`typescript/no-unsafe-member-access`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-member-access.html)                         |
| `@typescript-eslint/no-unsafe-return`                    | [`typescript/no-unsafe-return`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-return.html)                                       |
| `@typescript-eslint/no-unsafe-unary-minus`               | [`typescript/no-unsafe-unary-minus`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-unary-minus.html)                             |
| `@typescript-eslint/no-unused-expressions`               | [`eslint/no-unused-expressions`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-unused-expressions.html)                                     |
| `@typescript-eslint/no-unused-vars`                      | [`eslint/no-unused-vars`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-unused-vars.html)                                                   |
| `@typescript-eslint/no-wrapper-object-types`             | [`typescript/no-wrapper-object-types`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-wrapper-object-types.html)                         |
| `@typescript-eslint/only-throw-error`                    | [`typescript/only-throw-error`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/only-throw-error.html)                                       |
| `@typescript-eslint/prefer-as-const`                     | [`typescript/prefer-as-const`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-as-const.html)                                         |
| `@typescript-eslint/prefer-destructuring`                | [`eslint/prefer-destructuring`](https://oxc.rs/docs/guide/usage/linter/rules/eslint/prefer-destructuring.html)                                       |
| `@typescript-eslint/prefer-for-of`                       | [`typescript/prefer-for-of`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-for-of.html)                                             |
| `@typescript-eslint/prefer-includes`                     | [`typescript/prefer-includes`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-includes.html)                                         |
| `@typescript-eslint/prefer-namespace-keyword`            | [`typescript/prefer-namespace-keyword`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-namespace-keyword.html)                       |
| `@typescript-eslint/prefer-nullish-coalescing`           | [`typescript/prefer-nullish-coalescing`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-nullish-coalescing.html)                     |
| `@typescript-eslint/prefer-optional-chain`               | [`typescript/prefer-optional-chain`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-optional-chain.html)                             |
| `@typescript-eslint/prefer-promise-reject-errors`        | [`typescript/prefer-promise-reject-errors`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-promise-reject-errors.html)               |
| `@typescript-eslint/prefer-readonly`                     | [`typescript/prefer-readonly`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-readonly.html)                                         |
| `@typescript-eslint/prefer-string-starts-ends-with`      | [`typescript/prefer-string-starts-ends-with`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/prefer-string-starts-ends-with.html)           |
| `@typescript-eslint/require-await`                       | [`typescript/require-await`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/require-await.html)                                             |
| `@typescript-eslint/restrict-plus-operands`              | [`typescript/restrict-plus-operands`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/restrict-plus-operands.html)                           |
| `@typescript-eslint/restrict-template-expressions`       | [`typescript/restrict-template-expressions`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/restrict-template-expressions.html)             |
| `@typescript-eslint/triple-slash-reference`              | [`typescript/triple-slash-reference`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/triple-slash-reference.html)                           |
| `@typescript-eslint/unbound-method`                      | [`typescript/unbound-method`](https://oxc.rs/docs/guide/usage/linter/rules/typescript/unbound-method.html)                                           |

## Omitted Rules & Why

Also omitted, from the presets it includes: [`@ladamczyk/qoq-oxlint-js`](../oxlint-js#omitted-rules--why).

| ESLint Rule                            | Why Omitted                                                                                    | Alternative                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `@typescript-eslint/naming-convention` | No native rule in oxlint 1.100.0; loading @typescript-eslint via jsPlugins defeats Rust speed. | Use lint.engine: "eslint" if QoQ I/T/E prefix conventions are required.     |
| `@typescript-eslint/member-ordering`   | No native rule in oxlint 1.100.0.                                                              | Use lint.engine: "eslint" if field/constructor/method ordering is required. |
