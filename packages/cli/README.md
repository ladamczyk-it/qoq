# @ladamczyk/qoq-cli

![GitHub Actions Workflow Status](https://img.shields.io/github/actions/workflow/status/ladamczyk-it/qoq/main.yml?logo=github&style=for-the-badge)
![Docusaurus Build Status](https://img.shields.io/badge/dynamic/xml?url=https%3A%2F%2Fwp.hapi.ovh%2Fapi%2Fbadges%2Fladamczyk-it%2Fqoq%2Fcc.xml&query=%2FProjects%2FProject%2F%40lastBuildStatus&style=for-the-badge&logo=docusaurus&label=Docs)
![npm Downloads](https://img.shields.io/npm/dm/%40ladamczyk%2Fqoq-cli?logo=npm&style=for-the-badge)

![npm Version](https://img.shields.io/npm/v/%40ladamczyk%2Fqoq-cli?label=npm%20version)
![npm Unpacked Size](https://img.shields.io/npm/unpacked-size/%40ladamczyk%2Fqoq-cli?label=Size)
![npm License](https://img.shields.io/npm/l/%40ladamczyk%2Fqoq-cli?label=License&color=blue)

[![Homepage](https://img.shields.io/github/package-json/homepage/ladamczyk-it/qoq?label=Homepage&color=orange&style=plastic)](https://qoq.adamczyk.ovh/)
[![Author](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fladamczyk-it%2Fqoq%2Frefs%2Fheads%2Fmaster%2Fpackage.json&query=%24.author.name&label=Author&color=orange&style=plastic)](https://adamczyk.ovh/)

## Rationale

To maintain high code quality and simplify the use of static code analysis tools in both CI and Git hooks, we created **QoQ CLI**. It orchestrates multiple tools with minimal configuration, allowing you to run everything you need with just three simple commands:

- `qoq --check` – Runs a full code check, typically used in the CI lint step or pre-push hook.
- `qoq staged` – Checks only staged changes, typically used in the pre-commit hook.
- `qoq --fix` – Fixes issues where possible, typically triggered manually after hooks or a CI failure to quickly correct problems.

`qoq scan [--json] [--output <path>] [--timeout <ms>] [--production] [--graph] [--silent]` – On-demand vulnerability scan of `package-lock.json`. Not part of the checks above; see [scan docs](./docs/CONFIG.md#scan).

`qoq config --json` – Prints `qoq.config.*` as resolved (`{ filepath, config }`, or `filepath: null` and `{}` without one). Never prompts. The `qoq` skill reads its `future` switches from it.

With **QoQ CLI**, keeping your code clean and compliant is easier than ever.

The same CLI is the gate behind the `qoq` Claude Code skill, a guarded delivery loop in which nothing lands until the CLI passes it. See the [root README](../../README.md#-the-qoq-skill--a-guarded-delivery-loop-on-top-of-the-cli). Interactive runs end with a short hint about the skill. `qoq scan` prints it too. When the run found something the skill handles, the hint names the command for it (`fix`, `refactor` or `bump`). The hint is skipped when the skill is already installed, inside Claude Code, or with `hints: false`.

## Orchestrated checks

**Default checks** run on every command and need no configuration. Each can be skipped for a single run with its `--skip-*` flag:

- **Formatting** with Oxfmt (default) or Prettier (`--skip-format`), **JSCPD** copy-paste detection (`--skip-jscpd`), **Knip** unused-exports/dead-code (`--skip-knip`), and **linting** with ESLint (default) or Oxlint (`--skip-lint`).

**Periodic tools** are opt-in and advisory. They run on full runs at most once every `periodic.every` days (default 14), set through `periodic.tools`:

- `outdated` flags outdated, deprecated and stale dependencies via `@ladamczyk/outdated`. Skip it for one run with `--skip-outdated`.
- `check-engine` checks the `engines.node` settings of your dependencies via the optional peer `@ladamczyk/check-engine`. Skip it with `--skip-check-engine`.
- `check-target` suggests the latest safe TypeScript target from Browserslist coverage via the optional peer `@ladamczyk/check-target`. It needs a browserslist config. Skip it with `--skip-check-target`.

An enabled tool whose peer isn't installed doesn't stop the run: that tool shows as crashed with the install command, and qoq exits 2. See [periodic tools docs](./docs/CONFIG.md#periodic-tools).

**Optional checks** run only when their config block is present in `qoq.config.js`; omit the block to disable them, or skip for a single run with the matching `--skip-*` flag:

- **Stylelint** – CSS/SCSS linting, backed by the compliant `@ladamczyk/qoq-stylelint-css` or `@ladamczyk/qoq-stylelint-scss` template. Enabled via a `stylelint` block (`--skip-stylelint`).
- **Structurelint** – validates project file/folder structure, backed by `@ladamczyk/structurelint`. Enabled via a `structurelint` block (`--skip-structurelint`).
- **Skillslint** – lints Claude Code skill documentation, backed by `@ladamczyk/skillslint`. Enabled via a `skillslint` block (`--skip-skillslint`).
- **Justify-disable** – checks that lint-disable comments carry a justification, backed by the optional peer `@ladamczyk/justify-disable`. Enabled via a `justifyDisable` block with `severity` set to `warn` or `error` (`--skip-justify-disable`).

### How a run is scheduled

An arrow means the tool at its head waits for the tool at its tail to finish. Dotted arrows labelled `--fix` are extra waits that only a `--fix` run adds. Tools with nothing to wait for start at once.

```mermaid
flowchart TD
    subgraph W1["first wave on a check run"]
        KNIP["knip"]
        STRUCT["structurelint"]
        SKILLS["skillslint<br/>*under --fix: waits on the dotted edge*"]
        JD["justify-disable<br/>*under --fix: waits on the dotted edges*"]
        PERIODIC["outdated<br/>*only when listed or named*"]
        CE["check-engine<br/>*only when listed or named;<br/>under --fix: waits on the dotted edge*"]
        CT["check-target<br/>*only when listed or named;<br/>under --fix: waits on the dotted edge*"]
    end

    KNIP --> FORMAT["format"]
    FORMAT --> LINT["lint"]
    FORMAT --> STYLE["stylelint<br/>*only when configured*"]
    LINT --> JSCPD["jscpd"]
    STYLE --> JSCPD

    LINT -. "--fix" .-> JD
    STYLE -. "--fix" .-> JD
    FORMAT -. "--fix" .-> SKILLS
    FORMAT -. "--fix" .-> CE
    FORMAT -. "--fix" .-> CT

    JSCPD --> SELF
    STRUCT --> SELF
    SKILLS --> SELF
    JD --> SELF
    PERIODIC --> SELF
    CE --> SELF
    CT --> SELF
    SELF(["selfcheck<br/>*main thread, after every tool settles*"])
```

- A tool that crashes skips only the tools that depend on it, directly or through a chain (`upstream crashed`). Unrelated tools keep running.
- Findings never block anything: a tool with findings still lets the tools after it run.
- `--fix` never drops a tool. Every tool runs and reports; it only adds the dotted waits, which order the tools that rewrite the same files. Findings that no tool could fix still exit 1.
- Without a `stylelint` block Stylelint isn't part of the run, and JSCPD waits on `lint` alone.
- `--concurrency` (default `auto`) caps how many tools run at once.

## Install

    npm install @ladamczyk/qoq-cli

or run wizard directly via npx with

    npx -y @ladamczyk/qoq-cli --init

## Usage

First of all, if not configured via npx we need to run wizard manually, You can do it intentionally by running:

    qoq --init

But if no config file found, it will ask to create one every time You'll run check or fix. It supports monorepo without adding anything, based on `package.json` entry `workspaces`.

## Formatter and Linter

- `format` defaults to `oxfmt`; pass `format: { engine: 'prettier' }` in `qoq.config.js` to use Prettier instead. See [format docs](./docs/CONFIG.md#format).
- `lint` defaults to `eslint`; pass `lint: { engine: 'oxlint', configs: [...] }` in `qoq.config.js` to use Oxlint instead. See [lint docs](./docs/CONFIG.md#lint).

## Automatic configuration

Simply answer all the questions, and the wizard will generate initial configuration values for you. Once complete, it will install all necessary packages from the [@ladamczyk/qoq-\*](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-) workspace and create the following files in your project's root directory:

- `oxfmt.config.ts` – Supports IDE formatting with a pre-configured template (or `.prettierrc` when Prettier is picked).
- `eslint.config.js` – Connects the CLI-generated ESLint config with your IDE (or `oxlint.config.ts` when Oxlint is picked).
- `stylelint.config.js` – Connects the CLI-generated Stylelint config with your IDE (only when you enable the Stylelint check).
- `qoq.config.js` – Provides configuration for the CLI.

With this setup, you’ll be up and running quickly with minimal manual configuration.

## Manual configuration

When setting things up by yourself create these files manually:

1. `oxfmt.config.ts` (for default `oxfmt`) re-exporting `@ladamczyk/qoq-oxfmt`, or `.prettierrc` with `"@ladamczyk/qoq-prettier"` (when using `format: { engine: 'prettier' }`)
2. `eslint.config.js` (for default `eslint`) with custom config or re-export of QoQ settings in CommonJS

   ```js
   const config = require('@ladamczyk/qoq-cli/bin/eslint.config.cjs');

   module.exports = config;
   ```

   or ESM

   ```js
   import config from '@ladamczyk/qoq-cli/bin/eslint.config.mjs';

   export default config;
   ```

   (For `lint: { engine: 'oxlint' }`, create `oxlint.config.ts` re-exporting `@ladamczyk/qoq-cli/bin/oxlint.config.mjs` or `.cjs`.)

3. `stylelint.config.js` (only if you use the Stylelint check) with custom config or re-export of QoQ settings in CommonJs

   ```js
   const config = require('@ladamczyk/qoq-cli/bin/stylelint.config.cjs');

   module.exports = config;
   ```

   or ESM

   ```js
   import config from '@ladamczyk/qoq-cli/bin/stylelint.config.mjs';

   export default config;
   ```

4. `qoq.config.js` with config only for QoQ CLI, params described below

## Important notice to ESLint (and Stylelint) config

Since QoQ CLI re-creates config for the particular tool on execution You may end up with a situation that created `eslint.config.js` (and, when used, `stylelint.config.js`) config will try to import a file that doesn't exist yet. The same situation will occur when You checkout a fresh project and install dependencies. To avoid that please modify Your `package.json` file in `scripts` section by adding:

    "postinstall": "qoq --warmup"

We're not adding it to the package on purpose. Often 3rd party libraries with `postinstall` scripts are treated as suspicious due to the fact that You can execute there pretty much everything. Also `pnpm` totally ignores `postinstalls` entry.

## Configuration object in qoq.config.js

Needs to export an CommonJS or ESM [configuration object](./docs/CONFIG.md).

## Available options

CLI has its own documentation just run `qoq -help` or `qoq -h`.

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](./docs/PROJECT.md)
