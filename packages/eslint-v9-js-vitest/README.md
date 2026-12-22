# @ladamczyk/qoq-eslint-v9-js-vitest

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-js-vitest?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-js-vitest?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-js-vitest?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-js-vitest?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for JavaScript test files using Vitest. Extends `@ladamczyk/qoq-eslint-v9-js`.

## Rationale

Tired of setting up [ESLint](https://www.npmjs.com/package/eslint) from scratch for every new project? With the introduction of [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) in ESLint v9, we created a set of base templates for different setups. Check out all our [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-).

These configurations inherit from base presets and include all necessary packages and settings. The rules are opinionated, shaped by years of development experience, and can be used as a complete setup without any tweaks or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-eslint-v9-js-vitest

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-js-vitest'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code just import it in Your eslint config file.

### For CommonJS

```js
const { configs } = require("@ladamczyk/qoq-eslint-v9-js-vitest");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig({
  files: [...],
  extends: [configs.base],
});
```

### For ESM

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-js-vitest';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `vitestLayer` — only this package's delta on the JS base, as a flat-config layer for `defineConfig` composition (shared with `eslint-v9-ts-vitest`; deliberately excludes the JS-only relaxations)
- `configs.base` — the `defineConfig` array form: JS base → `vitestLayer` → JS-only relaxations, merged per file by ESLint's cascade

## Added on top of the JS base

- **Plugin**: `@vitest/eslint-plugin` (recommended rules), plus a hand-picked set
  (`no-duplicate-hooks`, `no-conditional-in-test`, `no-test-return-statement`,
  `no-large-snapshots`, `prefer-strict-equal`, `prefer-to-be`, `no-test-prefixes`,
  `no-conditional-tests`, `prefer-hooks-in-order`, `max-nested-describe`,
  `require-to-throw-message`) not part of vitest's own `recommended` config
- Vitest globals injected into `languageOptions`
- `sonarjs/no-duplicate-string` disabled (common in test fixtures)
- Several `TEST_ONLY_SONARJS_RULES` restored here are disabled again: ones that duplicate
  a `@vitest/eslint-plugin` recommended rule (`no-skipped-tests`, `no-exclusive-tests`,
  `no-duplicate-test-title`, `no-empty-test-title`, `assertions-in-tests`), ones that
  hard-gate on Chai usage a Vitest consumer never has (`disabled-timeout`,
  `chai-determinate-assertion`, `no-same-argument-assert`), and
  `no-incompatible-assertion-types`, which is a hard no-op without a typed-linting
  parser (this package has none — `eslint-v9-ts-vitest` re-enables it, since it does)

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-js-vitest

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
