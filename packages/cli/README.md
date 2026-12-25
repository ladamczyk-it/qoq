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
- Stylelint, Structurelint, Skillslint and Justify-disable are part of the run only with their config block; without one they get a row (`skipped: not configured`) only when named. Without a `stylelint` block JSCPD waits on `lint` alone.
- `--concurrency` (default `auto`) caps how many tools run at once.

## Install

    npm install @ladamczyk/qoq-cli

or run wizard directly via npx with

    npx -y @ladamczyk/qoq-cli --init

## Usage

First of all, if not configured via npx we need to run wizard manually, You can do it intentionally by running:

    qoq --init

The wizard also adds `qoq:check` and `qoq:fix` scripts to `package.json` if they are missing.

Without a terminal, `qoq --init --dry-run` prints every question, its default and the resulting config as JSON and writes nothing. `qoq --init --answers answers.json` (an object keyed by each question's `key`) applies it, and refuses a project that already has a config. The `/qoq init` skill command is built on these two.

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

Run `qoq --help` or `qoq -h` for the built-in help. `qoq [tools...]` runs only the named tools, e.g. `qoq lint format`.

Check commands accept these flags; `qoq scan` has [its own](./docs/CONFIG.md#scan):

| Flag                                                                                                                    | Effect                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--disable-cache`                                                                                                       | Skip caching for all tools                                                                                                                                                                                                                               |
| `--skip-{format,jscpd,knip,lint,outdated,check-engine,check-target,stylelint,structurelint,skillslint,justify-disable}` | Skip individual tools                                                                                                                                                                                                                                    |
| `--concurrency <auto\|off\|n>`                                                                                          | Size of qoq's own tool worker pool. `auto` (default) is max(1, physical cores - 1) workers, read from sysfs on Linux and the logical CPU count elsewhere; `off` runs one tool at a time; `n` runs n workers. It doesn't change parallelism inside a tool |
| `--production`                                                                                                          | Run Knip in production mode                                                                                                                                                                                                                              |
| `--config-hints`                                                                                                        | Show Knip config hints (hidden by default)                                                                                                                                                                                                               |
| `--silent`                                                                                                              | Suppress QoQ output                                                                                                                                                                                                                                      |
| `--dry-run`                                                                                                             | With `--init`: report the wizard as JSON, write nothing                                                                                                                                                                                                  |
| `--answers <file>`                                                                                                      | With `--init`: answer the wizard from a JSON file                                                                                                                                                                                                        |
| `--warmup`                                                                                                              | Pre-generate config files without running tools                                                                                                                                                                                                          |
| `--json`                                                                                                                | Write each tool's output to a JSON file in `--output`                                                                                                                                                                                                    |
| `--output <path>`                                                                                                       | Directory for JSON reports (default: `.qoq/reports`); requires `--json`                                                                                                                                                                                  |

### Exit codes

Check commands exit `0` when clean, `1` on findings and `2` when a tool crashed. A crash doesn't stop the run: it still finishes and reports, and only the tools that depend on the crashed one are skipped. `2` wins over `1`. A crash of the Selfcheck (the config health check, not a tool) exits `2` too; its warnings never fail a run. `130` when an interactive run is aborted (`Ctrl+C`, SIGINT or SIGTERM). An invalid `--concurrency` value also exits `2`, before anything runs.

## Interactive view

A check run shows one row per tool when stdin and stdout are both TTYs and the run is not in CI, not `staged`, and not `--json`, `--silent` or `--warmup`. With `--json`, `--silent` or `--warmup`, nothing prints except `<Name> crashed: <reason>` on stderr; a piped, CI or `staged` run prints plain rows.

- `↑`/`↓` move the focus.
- `Enter` or `Space` opens the focused row. `1`–`9` toggle the row with that number; a row past 9 has no number, so reach it with the arrows.
- A row with findings or a crash opens by itself when its tool finishes; close it and it stays closed. `a` opens every such row again and keeps the rows already open.
- An open row shows the tool's last 20 lines (the first 20 for Outdated, whose table starts with its header), fewer when the terminal is short. A tool that printed nothing shows `no output yet` while it is pending or running and `no output` once it has finished.
- When every tool has settled, every row opens in full (up to 20 lines each, even taller than the terminal; rows you closed open too), then the view closes by itself and prints the run summary, the footer and the `qoq logs <tool>` hint, which says that the logs above are cut to 20 lines per tool.
- `Ctrl+C` aborts: exit `130`, no summary, and the previous run's logs are kept.
- When the logs can't be written (a read-only or full disk), the run goes on without them: the summary prints, the exit code stays the tools' own, the `qoq logs <tool>` hint is left out, and `Could not save the run logs: <message>` goes to stderr after the summary. `--json` and `--silent` print nothing about it.
- `qoq logs <tool>` for a tool that printed nothing in the last run prints its row from the list and `<Name> printed nothing in the last run.`; a tool the last run doesn't list, or no last run, is still `No log for …` with exit `1`.

### Row colors

Green passed, red has findings or crashed, yellow passed but has something to report (the periodic tools never fail a run), gray was skipped. `NO_COLOR` turns colors off.

## Generated files

QoQ writes tool configs into its own `bin/` at runtime — your project only needs the root files below. Format (CJS vs ESM) is auto-detected from package.json's `type` field, unless overridden by `configType` in `qoq.config.js`.

**Consumer project root files** (created by `qoq --init`, thin re-exports for IDE support):

- `eslint.config.js` — re-exports `@ladamczyk/qoq-cli/bin/eslint.config.{m,c}js` (ESLint, the default lint engine)
- `oxlint.config.ts` — re-exports `@ladamczyk/qoq-cli/bin/oxlint.config.{m,c}js` (when `lint.engine` is `oxlint`)
- `stylelint.config.js` — re-exports `@ladamczyk/qoq-cli/bin/stylelint.config.{m,c}js`
- `.prettierrc` — points to a `@ladamczyk/qoq-prettier*` template (`@ladamczyk/qoq-prettier-with-json-sort` is deprecated: use `@ladamczyk/qoq-prettier`)
- `oxfmt.config.ts` — re-exports `@ladamczyk/qoq-oxfmt` (default engine); `require`/`module.exports` under `"type": "commonjs"`, `import` under `"type": "module"`

**Runtime-generated inside `node_modules/@ladamczyk/qoq-cli/bin/`** (do not edit):

| File                                 | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslint.config.{m,c}js`              | One `defineConfig({ extends: [configs.base, …], …block })` per `lint.configs` entry: each template's `configs.base` is extended and scoped to that entry's `files`/`ignores`, with the entry's own keys applied last so they win; includes `.gitignore` patterns. Templates use `eslint-config-prettier` (not `eslint-plugin-prettier`), so Prettier never runs through ESLint's rule pipeline — it only runs as its own standalone check |
| `oxlint.config.{m,c}js`              | One override per `lint.configs` entry, from its `qoq-oxlint-*` template's `configs.base`, which holds every layer already merged                                                                                                                                                                                                                                                                                                          |
| `knip.config.{m,c}js`                | Monorepo-aware: maps `workspaces` into Knip's workspace config                                                                                                                                                                                                                                                                                                                                                                            |
| `stylelint.config.{m,c}js`           | Plain JSON config: the `stylelint` block verbatim, with the template package prepended to `extends` so stylelint's own cascade merges it (consumer rules win; plugins/overrides concatenate)                                                                                                                                                                                                                                              |
| `.<tool>-lock`                       | Timestamp file per periodic tool (`.outdated-lock`) that throttles it to `periodic.every` days                                                                                                                                                                                                                                                                                                                                            |
| `.<tool>cache`                       | Per-tool cache directories (cleared on `--warmup`)                                                                                                                                                                                                                                                                                                                                                                                        |
| `report/lint-report.json`            | ESLint or Oxlint findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                               |
| `report/knip-report.json`            | Knip findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                           |
| `report/jscpd-report.json`           | JSCPD clones (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                            |
| `report/format-report.json`          | List of files with formatting issues (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                    |
| `report/stylelint-report.json`       | Stylelint findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                      |
| `report/structurelint-report.json`   | Structurelint violations (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                |
| `report/skillslint-report.json`      | Skillslint textlint problems + skill scores (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                             |
| `report/justify-disable-report.json` | Justify-disable findings (written when `--json` is passed)                                                                                                                                                                                                                                                                                                                                                                                |
| `logs/<tool>.log`                    | The tool's full output from the last run, readable text under `--json` too. Only for tools that printed something. Rewritten on every run except `--warmup` and runs aborted (`Ctrl+C`, SIGINT, SIGTERM), and wiped when the package is rebuilt or reinstalled                                                                                                                                                                            |
| `logs/last-run.json`                 | Time, exit code, durations and each tool's outcome. Rewritten on every run except `--warmup` and runs aborted (`Ctrl+C`, SIGINT, SIGTERM), and wiped when the package is rebuilt or reinstalled                                                                                                                                                                                                                                           |

### Last but not least

_Feel free to join us, please read [General Contributing Guidelines](https://github.com/ladamczyk-it/qoq/blob/master/.github/CONTRIBUTING.md)_

CLI technical documentation can be found [here](./docs/PROJECT.md)
