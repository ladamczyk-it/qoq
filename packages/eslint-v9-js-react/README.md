# @ladamczyk/qoq-eslint-v9-js-react

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-js-react?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-js-react?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-js-react?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-js-react?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for JavaScript + React projects. Extends `@ladamczyk/qoq-eslint-v9-js`.

## Rationale

Tired of setting up [ESLint](https://www.npmjs.com/package/eslint) from scratch for every new project? With the introduction of [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) in ESLint v9, we created a set of base templates for different setups. Check out all our [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-).

These configurations inherit from base presets and include all necessary packages and settings. The rules are opinionated, shaped by years of development experience, and can be used as a complete setup or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-eslint-v9-js-react

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-js-react'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

This package ships **ESM only** (its React plugin dependencies are ESM-only). Import the named `configs` export in your ESLint flat config — use `eslint.config.js` in an ESM project (`"type": "module"`) or `eslint.config.mjs` otherwise.

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-js-react';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `reactLayer` — only this package's delta on the JS base (React/JSX plugins, browser globals, restored React-only sonarjs rules, adjusted import-order/no-restricted-imports rules), as a flat-config layer for `defineConfig` composition (shared with `eslint-v9-ts-react`)
- `configs.base` — the `defineConfig` array form: JS base → `reactLayer`, merged per file by ESLint's cascade
- `noMultiCompRule` / `NO_MULTI_COMP_RULE_NAME` — the custom `no-multi-comp` rule (re-exported for TS-React to reuse)

## Added on top of the JS base

- **Plugins**: `@eslint-react`, `@stylistic`, `eslint-plugin-compat`, `eslint-plugin-react-refresh`
- `ecmaFeatures.jsx: true`
- Browser globals added on top of the JS base's node globals (so `window`/`document` don't trip `no-undef`)
- Import order rule adjusted: `react*` imports are placed before all other groups
- `lodash/debounce` restricted — use `use-debounce` in React projects
- Stylistic formatting rules are disabled (Prettier handles formatting)
- `@eslint-react/no-multi-comp` — our custom rule enforcing one React component per file (inspired by `react/no-multi-comp`, but it reuses `@eslint-react/core`'s function-component collector; legacy class components are not supported). Registered into the `@eslint-react` namespace via a shallow copy of the plugin. Takes no options.
- `react-refresh/only-export-components` — keeps jsx/tsx modules Fast-Refresh (HMR) safe by flagging files that mix component and non-component exports. Enabled with `allowConstantExport: true` (Vite-style constant exports are allowed). Not a `@eslint-react` rule — Fast Refresh is a separate concern, so it comes from the dedicated `eslint-plugin-react-refresh`.

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-js-react

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
