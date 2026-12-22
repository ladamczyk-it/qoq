# @ladamczyk/qoq-eslint-v9-js-jest-rtl

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-js-jest-rtl?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-js-jest-rtl?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-js-jest-rtl?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-js-jest-rtl?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for JavaScript test files using Jest + React Testing Library. Extends `@ladamczyk/qoq-eslint-v9-js-jest`.

## Rationale

Beign tired of setting up [Eslint](https://www.npmjs.com/package/eslint) all over again for new projects, on top of v9 [flatConfig](https://eslint.org/docs/latest/use/configure/configuration-files) , we created some base template for different setups (check all [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-)). Configs inherit from base ones and includes all necessary packages and settings. Rules are opinionated, configured from years of development experience, can be used as full setup without any tweaks or as base to Your own configs.

## Install

    npm install @ladamczyk/qoq-eslint-v9-js-jest-rtl

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-js-jest-rtl'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code just import it in Your eslint config file.

### For CommonJS

```js
const { configs } = require("@ladamczyk/qoq-eslint-v9-js-jest-rtl");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig({
  files: [...],
  extends: [configs.base],
});
```

### For ESM

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-js-jest-rtl';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `rtlLayer` — only this package's delta on top of JS-Jest (testing-library `flat/react` plugin/rules + `prefer-user-event`), as a flat-config layer for `defineConfig` composition (shared with `eslint-v9-ts-jest-rtl`)
- `configs.base` — the `defineConfig` array form: JS base → jest layer → `rtlLayer` → JS-only relaxations, merged per file by ESLint's cascade. Composed from delta layers only — never from `eslint-v9-js-jest`'s own `configs.base`, since `defineConfig` doesn't dedupe diamond extends and that would re-apply the JS base mid-chain and clobber the jest layer's rule restorations

## Added on top of JS-Jest

- **Plugin**: `eslint-plugin-testing-library` (`flat/react` config), plus
  `prefer-user-event` (not part of `flat/react`)
- `testing-library/prefer-screen-queries` disabled

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-js-jest-rtl

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
