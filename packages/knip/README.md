# @ladamczyk/qoq-knip

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-knip?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-knip?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-knip?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-knip?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

## Rationale

Tired of setting up [Knip](https://www.npmjs.com/package/knip) from scratch for every new project? We created a base template to simplify the process.

The configuration is opinionated, shaped by years of development experience, and can be used as a complete setup without any tweaks or as a foundation for your own configurations.

## Install

    npm install @ladamczyk/qoq-knip

## Usage

Package exports both CommonJS and ESM code just import it in Your knip config file.

### For CommonJS

```js
const { jsConfig, jsReactConfig, tsConfig, tsReactConfig } = require('@ladamczyk/qoq-knip');

module.exports = jsConfig;
```

### For ESM

```js
import { jsConfig, jsReactConfig, tsConfig, tsReactConfig } from '@ladamczyk/qoq-knip';

export default jsConfig;
```

## Exports

### `getKnipConfig(srcPath?, entry?, project?, ignore?, ignoreDependencies?, ignoreBinaries?, ignoreFiles?, ignoreMembers?, ignoreUnresolved?)`

Returns a Knip configuration object. All parameters are optional with sensible defaults.

| Parameter            | Default                  |
| -------------------- | ------------------------ |
| `srcPath`            | `'.src'`                 |
| `entry`              | `['{srcPath}/index.js']` |
| `project`            | `['{srcPath}/**/*.js']`  |
| `ignore`             | `['package.json']`       |
| `ignoreDependencies` | `[]`                     |
| `ignoreBinaries`     | `[]`                     |
| `ignoreFiles`        | `[]`                     |
| `ignoreMembers`      | `[]`                     |
| `ignoreUnresolved`   | `[]`                     |

### Pre-built configs

```js
import { jsConfig, jsReactConfig, tsConfig, tsReactConfig } from '@ladamczyk/qoq-knip';
```

| Export          | Entry            | Project glob                |
| --------------- | ---------------- | --------------------------- |
| `jsConfig`      | `.src/index.js`  | `.src/**/*.js`              |
| `jsReactConfig` | `.src/index.jsx` | `.src/**/*.{js,jsx}`        |
| `tsConfig`      | `.src/index.ts`  | `.src/**/*.{js,ts}`         |
| `tsReactConfig` | `.src/index.tsx` | `.src/**/*.{js,jsx,ts,tsx}` |

`tsConfig` and `tsReactConfig` also ignore `tsconfig.json` and `**/*.d.ts`.

### `./api`

`@ladamczyk/qoq-knip/api` — knip's `main`/`createOptions` for `@ladamczyk/qoq-cli`, ESM only.

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
