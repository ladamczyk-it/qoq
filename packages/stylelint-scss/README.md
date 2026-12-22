# @ladamczyk/qoq-stylelint-scss

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-stylelint-scss?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-stylelint-scss?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-stylelint-scss?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-stylelint-scss?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Blank lines are not checked: neither Prettier nor oxfmt adds them, so no rule reports a missing one. Property order is still enforced.

The preset no longer loads the Prettier plugin, so a config that sets `prettier/prettier` now reports an unknown rule. Remove that setting.

Stylelint configuration template for SCSS projects. Extends `@ladamczyk/qoq-stylelint-css`.

## Install

    npm install @ladamczyk/qoq-stylelint-scss

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-stylelint-scss'` in the `stylelint` block of `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code, just import it in Your Stylelint config file.

### For CommonJS

```js
const { baseConfig } = require('@ladamczyk/qoq-stylelint-scss');

module.exports = baseConfig;
```

### For ESM

```js
import { baseConfig } from '@ladamczyk/qoq-stylelint-scss';

export default baseConfig;
```

## Exports

- `baseConfig` — Stylelint config object for SCSS, ready to use or extend
- `default` — the same object, so `extends: ['@ladamczyk/qoq-stylelint-scss']` resolves

## Added on top of CSS base

- Replaces `stylelint-config-standard` with `stylelint-config-standard-scss`
- SCSS file override: `css-nesting` browser feature suppressed from unsupported-feature warnings
- `scss/operator-no-unspaced` is off

Blank lines are not checked: neither Prettier nor oxfmt adds them, so no rule reports a missing one. Property order is still enforced.

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
