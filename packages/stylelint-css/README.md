# @ladamczyk/qoq-stylelint-css

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-stylelint-css?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-stylelint-css?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-stylelint-css?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-stylelint-css?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Blank lines are not checked: neither Prettier nor oxfmt adds them, so no rule reports a missing one. Property order is still enforced.

The preset no longer loads the Prettier plugin, so a config that sets `prettier/prettier` now reports an unknown rule. Remove that setting.

Stylelint configuration template for CSS projects. All other `@ladamczyk/qoq-stylelint-*` packages extend this one.

## Install

    npm install @ladamczyk/qoq-stylelint-css

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-stylelint-css'` in the `stylelint` block of `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code, just import it in Your Stylelint config file.

### For CommonJS

```js
const { baseConfig } = require('@ladamczyk/qoq-stylelint-css');

module.exports = baseConfig;
```

### For ESM

```js
import { baseConfig } from '@ladamczyk/qoq-stylelint-css';

export default baseConfig;
```

## Exports

- `baseConfig` — Stylelint config object, ready to use or extend
- `default` — the same object, so `extends: ['@ladamczyk/qoq-stylelint-css']` resolves

## Included rule sets & plugins

| Source                                      | Purpose                                               |
| ------------------------------------------- | ----------------------------------------------------- |
| `stylelint-config-standard`                 | Standard CSS rules                                    |
| `stylelint-config-clean-order`              | Property declaration ordering                         |
| `stylelint-file-max-lines`                  | Max 600 lines per file                                |
| `stylelint-high-performance-animation`      | Warns on low-performance animation properties         |
| `stylelint-no-unsupported-browser-features` | Warns on unsupported CSS features (severity: warning) |

Blank lines are not checked: neither Prettier nor oxfmt adds them, so no rule reports a missing one. Property order is still enforced.

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
