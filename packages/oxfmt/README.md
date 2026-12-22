# @ladamczyk/qoq-oxfmt

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-oxfmt?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-oxfmt?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-oxfmt?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-oxfmt?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

## Rationale

Tired of setting up [oxfmt](https://www.npmjs.com/package/oxfmt) from scratch for every new project? We created a base template to make the process easier.

## Install

    npm install @ladamczyk/qoq-oxfmt

## Usage

Put this in Your `oxfmt.config.ts` file:

```ts
import config from '@ladamczyk/qoq-oxfmt';

export default config;
```

In a project with `"type": "commonjs"` in `package.json`, use `require`:

```ts
const config = require('@ladamczyk/qoq-oxfmt');

module.exports = config;
```

To change an option, spread the template:

```ts
import config from '@ladamczyk/qoq-oxfmt';

export default {
  ...config,
  printWidth: 120,
};
```

### Why `.ts` over `.js`

`oxfmt.config.ts` is the preferred default because bare `oxfmt` CLI runs and IDE extensions only
auto-discover `oxfmt.config.ts` (they ignore `oxfmt.config.js`, `.mjs`, and `.cjs` unless passed
explicitly with `-c`). A JavaScript config still works with `qoq` and `oxfmt -c` — point
`configPaths.format` at it in `qoq.config.js` (e.g. `'/oxfmt.config.js'`).

## Config

```json
{
  "trailingComma": "es5",
  "printWidth": 100,
  "singleQuote": true,
  "sortPackageJson": false,
  "sortImports": false
}
```

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
