# @ladamczyk/qoq-utils

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![NPM Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-utils?logo=npm&style=for-the-badge)

![NPM Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-utils?label=NPM%20version)
![NPM Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-utils?label=Size)
![NPM License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-utils?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

## Install

    npm install @ladamczyk/qoq-utils

## Usage

Package exports both CommonJS and ESM code, just import it in Your project.

### For CommonJS

```js
const { executeCommand } = require('@ladamczyk/qoq-utils');
```

### For ESM

```js
import { executeCommand } from '@ladamczyk/qoq-utils';
```

## Exports

### `executeCommand(command, args?, stdio?, captureOutput?)`

Promisified `child_process.spawn`. Returns `EExitCode` (0/1/2) by default, or the captured stdout string when `captureOutput` is `true`.

```ts
import { executeCommand, EExitCode } from '@ladamczyk/qoq-utils';

const code = await executeCommand('eslint', ['--fix', 'src']);
const output = await executeCommand('npm', ['outdated', '--json'], 'pipe', true);
```

### Package helpers

```ts
import { getPackageInfo, isPackageInstalled, getPackageJson } from '@ladamczyk/qoq-utils';

isPackageInstalled('typescript'); // boolean
getPackageInfo('typescript'); // { name, version, rootPath, packageJsonPath, packageJson }
getPackageJson(); // PackageJson | null — reads cwd package.json
getPackageJson('/some/path'); // reads from specific path
```

`getPackageInfo` throws if the package is not installed.

### Path helpers

```ts
import { getRelativePath, resolveCwdPath, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';

resolveCwdPath('/src/index.ts'); // absolute: process.cwd() + /src/index.ts
getRelativePath('/abs/path/to/file'); // strips process.cwd(), returns ./relative/path
resolveCwdRelativePath('/src'); // combines both: relative path resolved from cwd
```

### `sendStats(tool, options?)`

POSTs an anonymous usage count to `STATS_URL`, or fetches `PIXEL_URL` when the POST doesn't land. It never throws. Get the user's consent before calling it.

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_
