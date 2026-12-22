# @ladamczyk/qoq-jscpd

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-jscpd?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-jscpd?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-jscpd?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-jscpd?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

## Rationale

Tired of setting up [JSCPD](https://www.npmjs.com/package/jscpd) from scratch for every new project? We created a base template to make the process easier.

## Install

    npm install @ladamczyk/qoq-jscpd

## Usage

Just run JSCPD with `-c` flag like

    jscpd -c ./node_modules/@ladamczyk/qoq-jscpd/src/index.json

## Config (`src/index.json`)

```json
{
  "absolute": true,
  "format": "javascript,jsx,typescript,tsx",
  "ignore": [
    "**/*.spec.js",
    "**/*.spec.jsx",
    "**/*.spec.ts",
    "**/*.spec.tsx",
    "**/*.test.js",
    "**/*.test.jsx",
    "**/*.test.ts",
    "**/*.test.tsx"
  ],
  "threshold": "2"
}
```

- Checks JS, JSX, TS, and TSX files
- Ignores `*.spec.*` and `*.test.*` files: a spec pins literals copied from source, which is duplication by design
- Fails when code duplication exceeds 2%
- Uses absolute paths in output

The threshold is overridden by the `jscpd.threshold` field in `qoq.config.js` when used via `@ladamczyk/qoq-cli`.

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
