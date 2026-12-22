# @ladamczyk/qoq-prettier

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-prettier?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-prettier?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-prettier?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-prettier?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

## Rationale

Tired of setting up [Prettier](https://www.npmjs.com/package/prettier) from scratch for every new project? We created a base template to make the process easier.

## Install

    npm install @ladamczyk/qoq-prettier

## Usage

You can simply put `"@ladamczyk/qoq-prettier"` in Your `.prettierrc` file. or use it as a template:

### For CommonJS

```js
const config = require('@ladamczyk/qoq-prettier/config').default;

module.exports = {
  ...config,
};
```

### For ESM

```js
import config from '@ladamczyk/qoq-prettier/config';

export default {
  ...config,
};
```

## Config

```json
{
  "trailingComma": "es5",
  "printWidth": 100,
  "singleQuote": true
}
```

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
