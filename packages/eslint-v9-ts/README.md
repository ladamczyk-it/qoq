# @ladamczyk/qoq-eslint-v9-ts

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-ts?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-ts?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-ts?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-ts?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for TypeScript projects. Extends `@ladamczyk/qoq-eslint-v9-js` and adds TypeScript-specific rules.

## Rationale

Tired of setting up [ESLint](https://www.npmjs.com/package/eslint) from scratch for every new project? With the introduction of [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) in ESLint v9, we created a set of base templates for different setups. Check out all our [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-).

These configurations inherit from base presets and include all necessary packages and settings. The rules are opinionated, shaped by years of development experience, and can be used as a complete setup without any tweaks or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-eslint-v9-ts

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-ts'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code just import it in Your eslint config file. Three configs are exported under `configs`: `configs.base` for regular source files, `configs.test` — a relaxation of `configs.base` that disables the strictest type-aware unsafe-argument/unsafe-member-access rules for test files, and `configs.strict` — an opt-in layer on top of `configs.base` enabling additional hand-picked `typescript-eslint` `strict`-family rules.

### For CommonJS

```js
const { configs } = require('@ladamczyk/qoq-eslint-v9-ts');
const { defineConfig } = require('eslint/config');

module.exports = defineConfig(
  {
    files: ['**/*.ts'],
    extends: [configs.base],
  },
  {
    files: ['**/*.spec.ts'],
    extends: [configs.test],
  }
);
```

### For ESM

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-ts';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  {
    files: ['**/*.ts'],
    extends: [configs.base],
  },
  {
    files: ['**/*.spec.ts'],
    extends: [configs.test],
  }
);
```

Use `configs.strict` in place of (or layered on top of) `configs.base` to opt into the additional strictness rules.

## Exports

- `tsLayer` — only this package's delta on the JS base (TypeScript parser, `@typescript-eslint` rule sets, import-x TS adjustments, naming conventions, etc.), as a flat-config layer for `defineConfig` composition (shared with every `eslint-v9-ts-*` sibling)
- `testLayer` — delta layer with test-file relaxations (disables `@typescript-eslint/no-unsafe-argument`, `@typescript-eslint/no-unsafe-member-access`, `sonarjs/no-duplicate-string`; `no-unsafe-assignment` is already off in `tsLayer`)
- `strictLayer` — opt-in strictness delta layer: hand-picked type-aware rules from typescript-eslint's `strict` family (`no-non-null-assertion`, `no-unnecessary-condition`, `prefer-reduce-type-parameter`, `use-unknown-in-catch-callback-variable`)
- `configs.base` / `configs.test` / `configs.strict` — `defineConfig` array forms (JS base + the matching layers), merged per file by ESLint's cascade

## Added on top of the JS base

- **Parser**: `typescript-eslint` with `projectService: true`
- **Resolver**: `eslint-import-resolver-typescript` (replaces the Node resolver)
- **Plugins**: `@typescript-eslint`
- **Rule sets**: `typescript-eslint/recommended` + `recommended-requiring-type-checking` at their
  native severities (`no-unsafe-assignment`/`no-misused-promises` are tuned by hand)
- **import-x**: inherits the JS base's import-x rules (`recommended` + `no-cycle`
  `ignoreExternal: true` + `order`/`no-empty-named-blocks`/`no-mutable-exports`/`no-named-default`),
  layers `eslint-plugin-import-x`'s own `typescript` config on top (turns `import-x/named` off), and
  additionally disables `namespace`/`default`/`no-named-as-default-member` — TypeScript's compiler
  already guarantees what they check and they're among the slowest import-x rules.
- **Extra hand-picked rules not in either recommended set**: `no-import-type-side-effects`,
  `no-deprecated`, `no-shadow`

## Naming conventions enforced

| Selector                       | Convention             |
| ------------------------------ | ---------------------- |
| Interfaces                     | `I` prefix, PascalCase |
| Type aliases                   | `T` prefix, PascalCase |
| Enums                          | `E` prefix, PascalCase |
| Enum members                   | UPPER_CASE             |
| Classes                        | PascalCase             |
| Static class properties        | UPPER_CASE             |
| Methods, functions, parameters | camelCase              |

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-ts

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
