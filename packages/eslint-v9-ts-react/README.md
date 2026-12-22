# @ladamczyk/qoq-eslint-v9-ts-react

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-ts-react?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-ts-react?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-ts-react?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-ts-react?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

ESLint flat config template for TypeScript + React projects. Composes `@ladamczyk/qoq-eslint-v9-js-react`'s `reactLayer` and `@ladamczyk/qoq-eslint-v9-ts`'s `tsLayer`.

## Rationale

Tired of setting up [ESLint](https://www.npmjs.com/package/eslint) from scratch for every new project? With the introduction of [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) in ESLint v9, we created a set of base templates for different setups. Check out all our [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-).

These configurations inherit from base presets and include all necessary packages and settings. The rules are opinionated, shaped by years of development experience, and can be used as a complete setup without any tweaks or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-eslint-v9-ts-react

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-ts-react'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

This package ships **ESM only** (its React plugin dependencies are ESM-only). Import the named `configs` export in your ESLint flat config — use `eslint.config.js` in an ESM project (`"type": "module"`) or `eslint.config.mjs` otherwise.

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-ts-react';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `tsReactLayer` — only this package's own delta on top of the composed chain (typescript-eslint's `recommended-typescript` react rules)
- `configs.base` — the `defineConfig` array form: the full chain (JS base → React layer → ts layer → `tsReactLayer`), merged per file by ESLint's cascade

## Inheritance

Composes JS-React's `reactLayer` (plugins: `@eslint-react`, `@stylistic`, `compat`, `react-refresh`) with `eslint-v9-ts`'s `tsLayer` (TypeScript parser + `@typescript-eslint` rules) and this package's own `tsReactLayer` (`@eslint-react/recommended-typescript` rules), all as delta layers merged per file by ESLint's cascade — never from another package's own `configs.*`, since `defineConfig` doesn't dedupe diamond extends. The custom `@eslint-react/no-multi-comp` rule (defined in `eslint-v9-js-react`) is inherited via `reactLayer`; layer composition never clobbers it, so it needs no re-assertion here. The Fast-Refresh rule `react-refresh/only-export-components` is likewise inherited from `reactLayer` unchanged.

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-ts-react

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
