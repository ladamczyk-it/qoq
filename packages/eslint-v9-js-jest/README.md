# @ladamczyk/qoq-eslint-v9-js-jest

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-js-jest?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-js-jest?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-js-jest?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-js-jest?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for JavaScript test files using Jest. Extends `@ladamczyk/qoq-eslint-v9-js`.

## Rationale

Beign tired of setting up [Eslint](https://www.npmjs.com/package/eslint) all over again for new projects, on top of v9 [flatConfig](https://eslint.org/docs/latest/use/configure/configuration-files) , we created some base template for different setups (check all [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-)). Configs inherit from base ones and includes all necessary packages and settings. Rules are opinionated, configured from years of development experience, can be used as full setup without any tweaks or as base to Your own configs.

## Install

    npm install @ladamczyk/qoq-eslint-v9-js-jest

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-js-jest'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code just import it in Your eslint config file.

### For CommonJS

```js
const { configs } = require("@ladamczyk/qoq-eslint-v9-js-jest");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig({
  files: [...],
  extends: [configs.base],
});
```

### For ESM

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-js-jest';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `jestLayer` — only this package's delta on the JS base (Jest plugin + globals, restored test-lifecycle sonarjs rules, jest-specific extras), as a flat-config layer for `defineConfig` composition (shared with `eslint-v9-ts-jest`; deliberately excludes the JS-only relaxations)
- `configs.base` — the `defineConfig` array form: JS base → `jestLayer` → JS-only relaxations, merged per file by ESLint's cascade

## Added on top of the JS base

- **Plugin**: `eslint-plugin-jest` (recommended rules), plus `no-duplicate-hooks`,
  `no-large-snapshots`, `prefer-strict-equal`, `no-conditional-in-test`,
  `require-to-throw-message`, `no-test-return-statement`, `prefer-to-be`,
  `prefer-hooks-in-order`, `max-nested-describe` (not part of jest's own
  `recommended` config)
- Jest globals injected into `languageOptions`
- `sonarjs/no-duplicate-string` disabled (common in test fixtures)
- Several `TEST_ONLY_SONARJS_RULES` restored here are disabled again:
  ones that duplicate an `eslint-plugin-jest` recommended rule (`no-skipped-tests`,
  `no-exclusive-tests`, `no-duplicate-test-title`, `assertions-in-tests`,
  `no-empty-test-title`), ones that hard-gate on Mocha/Chai usage a Jest consumer never
  has (`disabled-timeout`, `chai-determinate-assertion`, `no-same-argument-assert`),
  and `no-incompatible-assertion-types`, which is a hard no-op without a typed-linting
  parser (this package has none — `eslint-v9-ts-jest` re-enables it, since it does)

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-js-jest

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
