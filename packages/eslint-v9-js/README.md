# @ladamczyk/qoq-eslint-v9-js

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-eslint-v9-js?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-eslint-v9-js?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-eslint-v9-js?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-eslint-v9-js?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

Base ESLint flat config template for vanilla JavaScript projects. All other `@ladamczyk/qoq-eslint-v9-*` packages extend this one.

## Rationale

Tired of setting up [ESLint](https://www.npmjs.com/package/eslint) from scratch for every new project? With the introduction of [Flat Config](https://eslint.org/docs/latest/use/configure/configuration-files) in ESLint v9, we created a set of base templates for different setups. Check out all our [@ladamczyk/qoq-eslint-v9-\* packages](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-eslint-v9-).

These configurations inherit from base presets and include all necessary packages and settings. The rules are opinionated, shaped by years of development experience, and can be used as a complete setup or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-eslint-v9-js

## Usage

With `@ladamczyk/qoq-cli`, set `template: 'qoq-eslint-v9-js'` on a `lint.configs` entry in `qoq.config.js`. To use the package directly:

Package exports both CommonJS and ESM code, just import it in Your eslint config file.

### For CommonJS

```js
const { configs } = require("@ladamczyk/qoq-eslint-v9-js");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig({
  files: [...],
  extends: [configs.base],
});
```

### For ESM

```js
import { configs } from '@ladamczyk/qoq-eslint-v9-js';
import { defineConfig } from 'eslint/config';

export default defineConfig({
  files: [...],
  extends: [configs.base],
});
```

## Exports

- `jsLayer` — the root delta layer of the qoq ESLint configuration chain, as a plain flat-config object. Every downstream `@ladamczyk/qoq-eslint-v9-*` package consumes it directly in its own `configs.*` chain; prefer `configs.base` below for your own composition
- `configs.base` — `jsLayer` wrapped in a `defineConfig` array, for ESLint-native composition (`defineConfig({ files: [...], extends: [configs.base] })`)
- `EslintLayer` — the type every `eslint-v9-*` package's delta layer is declared with
- `EslintConfig` / `EslintConfigPlugin` — TypeScript types for config objects and plugins
- `getNoRestrictedImportsPaths(extra?)` — returns `no-restricted-imports` paths array; auto-detects lodash and es-toolkit in the consumer project and adds usage guidance
- `getNoRestrictedImportsRule(extraPaths?)` — the full `no-restricted-imports` rule entry (paths above + the one-level-back relative-import pattern), so extending packages can add paths without re-assembling the tuple
- `restoreSonarjsRules(names, excluded?)` — rule entries re-enabling a disabled sonarjs group (`TEST_ONLY_SONARJS_RULES` / `REACT_ONLY_SONARJS_RULES`) at sonarjs's own recommended severity
- `@ladamczyk/qoq-eslint-v9-js/stats` subpath — `getEnabledRuleNames(config)` and `getEnabledDeprecatedRules(config, statsDir)` read a `@eslint/config-inspector build` payload (a package's `stats/` dir) so a test can fail when the config enables a deprecated rule

## Included plugins & key rules

| Plugin                   | Purpose                                          |
| ------------------------ | ------------------------------------------------ |
| `@eslint/js`             | JS recommended rules                             |
| `eslint-config-prettier` | Disables rules that conflict with Prettier       |
| `eslint-plugin-import-x` | Import ordering, cycles, duplicates              |
| `eslint-plugin-sonarjs`  | Code quality (cognitive complexity, duplication) |

Prettier is not run through ESLint — it's a separate, standalone check (`@ladamczyk/qoq-prettier*` + the CLI's Prettier executor). `eslint-config-prettier` only turns off ESLint/plugin rules that would otherwise fight Prettier's formatting.

Key limits: max 600 lines per file, max 200 lines per function. Relative imports deeper than one level (`../../*`) are forbidden — use path aliases instead.

## Rules preview with ESLint Config Inspector

To preview all rules defined by this config simply run:

    npx -y @ladamczyk/qoq-eslint-v9-js

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](../cli/docs/PROJECT.md)
