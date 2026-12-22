# @ladamczyk/qoq-eslint-v9-ts-jest-rtl

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-ts-jest-rtl?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-ts-jest-rtl?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-ts-jest-rtl?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-ts-jest-rtl?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for TypeScript test files using Jest + React Testing Library. Extends `@ladamczyk/qoq-eslint-v9-ts-jest`.

## Rationale

Tired of setting up [ESLint](https://www.npmjs.com/package/eslint) from scratch for every new project? With the introduction of [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) in ESLint v9, we created a set of base templates for different setups. Check out all our [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-).

These configurations inherit from base presets and include all necessary packages and settings. The rules are opinionated, shaped by years of development experience, and can be used as a complete setup or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-eslint-v9-ts-jest-rtl

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-ts-jest-rtl'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code just import it in Your eslint config file.

### For CommonJS

```js
const { configs } = require("@ladamczyk/qoq-eslint-v9-ts-jest-rtl");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig({
  files: [...],
  extends: [configs.base],
});
```

### For ESM

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-ts-jest-rtl';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `tsJestRtlLayer` — only this package's own delta on top of the composed chain (empty rules — it just names the config node; `rtlLayer`'s own restorations are never clobbered under layer composition, so there's nothing left to re-add)
- `configs.base` — the `defineConfig` array form: the full chain (JS base → jest layer → RTL layer → ts layer → ts test relaxations → ts-jest layer → `tsJestRtlLayer`), merged per file by ESLint's cascade. `rtlLayer` sits before the TS layers so TS-layer decisions still win, matching the legacy merge order

## Inheritance

Composes JS-Jest's `jestLayer`, JS-Jest-RTL's `rtlLayer`, and `eslint-v9-ts`'s `tsLayer`/`testLayer` with `eslint-v9-ts-jest`'s `tsJestLayer`, all as delta layers — never from another package's own `configs.*`, since `defineConfig` doesn't dedupe diamond extends. The JS-only `sonarjs/no-incompatible-assertion-types` disable that `eslint-v9-js-jest-rtl` appends to its own chain is deliberately absent here — this package has type information, so that rule stays enabled.

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-ts-jest-rtl

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
