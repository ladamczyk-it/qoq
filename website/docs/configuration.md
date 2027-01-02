---
sidebar_position: 3
sidebar_label: Configuration
title: qoq.config.js configuration reference and defaults
description: 'How to configure qoq in qoq.config.js/.ts: format, lint (ESLint/Oxlint), Knip, JSCPD, Stylelint, periodic tools, scan, prLines, and future switches.'
keywords:
  - qoq configuration
  - qoq.config.js
  - qoq.config.ts
  - ESLint Prettier Knip config
  - AI quality gate
  - qoq future switches
  - agy acp transport
  - prLines stacked PRs
---

# QoQ configuration reference

`qoq.config.js` exports a single configuration object. Every section is optional and falls back to opinionated defaults.

## TypeScript config

The config can be authored as `qoq.config.{js,ts,mjs,cjs}`. For a TypeScript config, import the exported `QoqConfig` type and annotate the object with `satisfies` — this gives you autocomplete and type-checking while keeping the literal's own inferred type intact:

```ts
import type { QoqConfig } from '@ladamczyk/qoq-cli';

export default {
  srcPath: './src',
} satisfies QoqConfig;
```

Prefer `satisfies QoqConfig` over a `: QoqConfig` annotation: it still validates every field against the schema, but it doesn't widen the literal to the type, so the precise types of what you wrote stay visible to the rest of your tooling.

A `qoq.config.ts` is type-stripped in memory (Node's `stripTypeScriptTypes`, engine `^22.22.2 || ^24.15.0 || >=26.0.0`) and imported as a data URL — no temporary `qoq.config.ts.<uuid>.mjs` is written next to it, so nothing can leak into the project root if a run is killed. Bare and relative `import`s in the config still resolve from its real location, exactly as they would from a file on disk.

## General

- **`srcPath`** (default `./src`) — fallback path used when a tool isn't given explicit sources.
- **`configType`** (`'CJS' | 'ESM'`) — overrides the module format auto-detected from your own `package.json`'s `type` field, for the config files QoQ generates for the underlying tools (ESLint, Stylelint, …). Explicit config authoring only — the Config Wizard doesn't offer it.
- **`configPaths`** — override where the CLI looks for each tool's config. Each override must begin with a leading `/`, which resolves relative to `process.cwd()`.
- **`hints`** (default `true`) — set to `false` to hide the [qoq skill hint](./index.mdx#the-qoq-skill) that interactive runs, `qoq scan` and `--init` print at the end. It is never printed in CI, under `staged`, `--silent` or `--warmup`, when output is piped, inside Claude Code, or once the skill is installed.
- **`future`** — opt-ins for experimental features, all off by default. The CLI reads none of them; the [qoq skill](./skills/qoq/index.md#experimental-switches) does:
  - `unstable_skill_docs` — `/qoq execute` documents every delivered milestone, as if run with `--docs`.
  - `unstable_skill_bump_with_scan` — `/qoq bump` also plans fixes for known vulnerabilities from `qoq scan`, as if run with `--scan`.
  - `unstable_skill_diagrams` — `qoq-artist` draws validated Mermaid charts into the plan before approval in `/qoq plan` and `/qoq replan`, and into each milestone's docs in `/qoq execute` when docs are on too, as if run with `--diagrams`. Standalone `/qoq mermaid` needs no switch.
  - `unstable_skill_plan_jira`, `unstable_skill_plan_linear`, `unstable_skill_plan_trello` — allow `/qoq plan --tool <tracker>` and `/qoq execute --source <tracker>`. Unlike the others, the flag alone is not enough: without the matching switch the run stops before it starts, because only `local` is tested.
  - `unstable_skill_agy_sheriff`, `unstable_skill_agy_review` — run `qoq-sheriff` (on `gemini-4-neon-high`) and both axes of `qoq-reviewer` (on `gemini-helium-high`) on Antigravity (`agy`) instead of Claude, in `/qoq sheriff`, `/qoq review`, and every `/qoq execute` milestone (and per-ticket sweeps / end-of-plan pass), as if run with `--agy` (`execute` takes no `--agy` flag and reads these config keys only). `agy` reads each agent's own file and returns its exact output; any return that doesn't validate falls back cold to Claude Code, so a gate never skips. `agy` is used only when `agy --version` runs and `permissions.allow` in `~/.gemini/antigravity-cli/settings.json` holds read-only commands only.
  - `unstable_skill_agy_test_advisor` — run `qoq-test-advisor` (on `gemini-helium-high`), which suggests the cases a ticket's tests should cover before its developer starts, on `agy` in `/qoq execute`. Config-only (there is no CLI flag). Any return that doesn't validate falls back cold to Claude Code.
  - `unstable_skill_agy_explore`, `unstable_skill_agy_architect` — run `/qoq plan` and `/qoq replan` exploration (`Explore`, on `gemini-helium-high`, returning a verified YAML context pack) and `qoq-architect` (on `gemini-4-neon-high`) on `agy`, as if run with `--agy`. Any return that doesn't validate falls back cold to Claude Code.
  - `unstable_skill_agy_transport` — `'acp'` (default) or `'ipc'`: how the skill drives `agy` for the roles above. `'acp'` runs `agy acp` (Agent Client Protocol, JSON-RPC over stdio), one process per call with no daemon; `'ipc'` runs `agy -p` behind the IPC bridge daemon, with the same validation and fallback, so the two can be compared. If `agy acp --help` fails, the run drops to `'ipc'` with one line.
- **`stats`** (`true | false`) — consent for [anonymous usage statistics](./index.mdx#usage-statistics). Left out of the config it means "not asked yet", and the CLI asks once — on the first interactive run that has a config file to record the answer in — then writes the key back here. Set it by hand to answer without being asked.
- **`learning`** (`true | false`, default `true`) — lets the [qoq skill](./skills/qoq/index.md) offer to file its retro's planning and skill lessons, and problems hit in experimental skill features (`future.unstable_skill_*` or experimental flags), as previewed GitHub issues on `ladamczyk-it/qoq` (or `+1`/comment on an existing duplicate). Separate from `stats`, which promises a count and nothing more; the CLI itself never reads it. Each issue is previewed in full and only the ones you pick are posted, under your GitHub name. Set `learning: false` to stop any attempt (nothing is searched, shown, or filed). Code lessons are never filed.
- **`prLines`** (`number | false`, default `1000`) — target changed lines per stacked pull request that [`/qoq execute`](./skills/qoq/execute.md#how-do-stacked-pull-requests-work-during-execute) opens while a plan runs (excluding `.qoq/`, lockfiles, snapshots, and `linguist-generated` files). Set `false` to turn stacked pull requests off. Requires `gh` ≥ 2.90.0 and the `gh-stack` extension (≥ 0.3.0), plus merge commits enabled on the repository. The CLI itself never reads it; the skill reads it through `qoq config --json`.

```js
{
  srcPath: './src',
  configPaths: {
    lint: '/eslint.config.js', // or '/oxlint.config.ts' for oxlint
    format: '/oxfmt.config.ts', // or '/.prettierrc' for prettier
    stylelint: '/stylelint.config.js',
  },
}
```

For example, an ESLint config stored at `configs/eslint.config.local.js` is referenced as `/configs/eslint.config.local.js`.

To change the target size for stacked pull requests in `/qoq execute` — or turn them off — set `prLines` in `qoq.config.js`:

```js
export default {
  prLines: 600, // default 1000; set false to disable stacked PRs
};
```

To opt a project into experimental Antigravity (`agy`) delegation for `sheriff`, `review`, `plan`, `replan`, and `execute`:

```js
export default {
  future: {
    unstable_skill_agy_sheriff: true,
    unstable_skill_agy_review: true,
    unstable_skill_agy_test_advisor: true,
    unstable_skill_agy_explore: true,
    unstable_skill_agy_architect: true,
    unstable_skill_agy_transport: 'acp', // default ('agy acp'); set 'ipc' for the bridge daemon
  },
};
```

## Periodic tools

```js
{
  periodic: {
    every: 14, // whole days between full runs (default 14; 0 = every full run)
    tools: ['outdated'], // optional: 'outdated', 'check-engine', 'check-target'
  },
}
```

Periodic tools are opt-in and advisory: they run on full runs only (`qoq --check`, `qoq --fix`), never in `qoq staged`, and a failed check (such as an offline registry) shows `skipped` without changing the exit code.

- `outdated` — flags outdated, deprecated, and stale dependencies via [Outdated](https://outdated.adamczyk.ovh/docs/qoq). Skip for one run with `--skip-outdated`.
- `check-engine` — checks dependency `engines.node` compatibility via optional peer `@ladamczyk/check-engine`. Skip with `--skip-check-engine`.
- `check-target` — suggests the latest safe TypeScript target from Browserslist coverage via optional peer `@ladamczyk/check-target`. Skip with `--skip-check-target`.

Run one immediately (ignoring `every` and leaving its lock untouched) with `qoq outdated --json`, `qoq check-engine`, or `qoq check-target`. The removed `npm` tool, `npm.checkOutdatedEvery`, and `--skip-npm` are documented in the [v7 → v8 Migration Guide](./migration.md#v7-to-v8).

## Format

```js
{
  format: {
    engine: 'oxfmt', // optional: 'oxfmt' (default) or 'prettier'
    sources: ['.'],  // paths to format; defaults to [srcPath]
  },
}
```

- `engine` is optional and defaults to **`'oxfmt'`**. Set `'prettier'` to keep using Prettier.
- `--skip-format` skips it for one run; `--json` writes `format-report.json`.
- `configPaths.format` defaults to `/oxfmt.config.ts` for `oxfmt` and `/.prettierrc` for `prettier`.
- Both engines respect `.prettierignore`; `oxfmt` also reads `ignorePatterns` from `oxfmt.config.ts`.
- `oxfmt` runs through its JS API (`format()`): `.editorconfig` and `.jsonc` configs are not read, and non-empty `associations` fails in `oxfmt@0.85.0`.
- `@ladamczyk/qoq-prettier-with-json-sort` is deprecated — use `@ladamczyk/qoq-prettier`.

When running `qoq staged [files...]`, staged files narrow `format.sources` rather than widening it: staged paths are intersected with the expanded `format.sources` (or `[srcPath]` by default), so a staged file outside `sources` — such as a root `qoq.config.ts` when `sources` is `['./src']` — is skipped rather than failing a pre-commit hook that a full `qoq --check` passes. This matches how `lint`'s `files` and Stylelint's glob already scope staged runs.

## JSCPD

```js
{
  jscpd: {
    format: [...], // see jscpd docs
    ignore: [...], // see jscpd docs
    threshold: 2,  // max allowed duplication %, default 2
  },
}
```

## Knip

```js
{
  knip: {
    entry: [...],              // default: [${srcPath}/{index,cli,main,root}.{ts,tsx,js,jsx}]
    project: [...],            // default: [${srcPath}/**/*.{ts,tsx,js,jsx}]
    ignore: [...],
    ignoreDependencies: [...], // default: ['@ladamczyk/qoq-*']
    ignoreBinaries: [...],
    ignoreFiles: [...],
    ignoreMembers: [...],
    ignoreUnresolved: [...],
    workspaces: { website: {} }, // extra Knip workspaces, passed to Knip verbatim
  },
}
```

File extensions in the `entry`/`project` defaults are derived from the QoQ modules you have installed.

`workspaces` adds extra Knip [workspaces](https://knip.dev/features/monorepos-and-workspaces), passed to Knip's config verbatim. Use it for a nested package with its own `package.json` that isn't an npm workspace, such as a docs site in `website/`: Knip then checks that directory's dependencies against its own `package.json`, and stops counting its files as the root's. Each value is a Knip workspace config (`entry`, `project`, `ignoreDependencies`, …); `{}` leaves it to Knip's plugins. When it's set and the repo has no npm `workspaces`, `entry` and `project` move under the root workspace `"."`; with npm `workspaces`, these entries are merged over them.

## Lint

Use `lint` with **`engine: 'eslint'`** (default) or **`engine: 'oxlint'`**. The `template` value in each `configs` entry is the **unscoped** package name (the CLI prepends `@ladamczyk/` for you), so write `qoq-eslint-v9-ts` or `qoq-oxlint-ts`:

```js
{
  lint: {
    engine: 'eslint', // optional: 'eslint' (default) or 'oxlint'
    configs: [
      {
        template: 'qoq-eslint-v9-ts', // or 'qoq-oxlint-ts' for oxlint
        files: ['packages/**/src/**/*.ts'],
        ignores: ['**/*.spec.ts'],
        rules: {}, // additional rules
      },
      {
        template: 'qoq-eslint-v9-ts-vitest', // or 'qoq-oxlint-ts-vitest' for oxlint
        files: ['packages/**/src/**/*.spec.ts'],
      },
    ],
  },
}
```

- **ESLint** templates: `qoq-eslint-v9-{js,ts,js-react,ts-react,js-jest,ts-jest,js-jest-rtl,ts-jest-rtl,js-vitest,ts-vitest,js-vitest-rtl,ts-vitest-rtl}`. Generated configs compose each entry with `defineConfig({ extends: [configs.base], ...yourBlock })` (v6.0.0+).
- **Oxlint** templates (pinned to `oxlint@1.100.0`) have the same names: `qoq-oxlint-{js,ts,js-react,ts-react,js-jest,ts-jest,js-jest-rtl,ts-jest-rtl,js-vitest,ts-vitest,js-vitest-rtl,ts-vitest-rtl}`. Each preset includes the ones it builds on, so one entry per set of files is enough. `lint.engine` stays `'eslint'` by default because the React presets still omit 37 ESLint rules (parity 88.3% and 89.8%). `OxlintExecutor` spawns `oxlint` without a cache and ignores `--fix` when `--json` is passed.
- `--skip-lint` skips it for one run; `--json` writes `lint-report.json`. `configPaths.lint` defaults to `/eslint.config.js` for ESLint and `/oxlint.config.ts` for Oxlint.
- Under `qoq staged [files...]`, both ESLint and Oxlint drop paths that no longer exist on disk and skip cleanly (`no matching files`) when every staged file is deleted or outside what the lint config matches — so a docs-only or deletion-only commit passes instead of crashing. A full `qoq --check` that finds nothing to lint still fails because that indicates a broken config.
- See the [v7 → v8 Migration Guide](./migration.md#v7-to-v8) for upgrading from the removed `eslint` key and `--skip-eslint`.

## Stylelint

Use a standard Stylelint [config object](https://stylelint.io/user-guide/configure) and extend a QoQ preset via `template`. As with ESLint, the value is the **unscoped** package name — `qoq-stylelint-css` or `qoq-stylelint-scss` (the SCSS preset extends the CSS one). Omit the whole `stylelint` section to disable it:

```js
{
  stylelint: {
    template: 'qoq-stylelint-css', // or 'qoq-stylelint-scss'
    strict: false, // true = fail on warnings
  },
}
```

## Structurelint

Validates your project's file/folder structure via [Structurelint](https://structurelint.adamczyk.ovh/docs/qoq). It runs only when a `structurelint` section is present; omit the section to disable it (unconfigured runs omit it from the summary unless you name `qoq structurelint` explicitly). Unlike the other sections, this one isn't a separate config-file pointer — the block mirrors Structurelint's own config shape (`IStructureConfig`) directly, so you author the rules inline in `qoq.config.*` instead of a standalone `structure.config.{ts,js,mjs}`:

```js
{
  structurelint: {
    structureRoot: '.', // root folder to validate, default '.'
    ignorePatterns: ['*.d.ts'], // optional glob-ish names/paths to ignore
    rules: {}, // optional reusable named rules, referenced from `structure` via `{ ruleId }`
    structure: [
      // required — allowed children of the root folder
    ],
  },
}
```

`structure` is required — the CLI errors out if the `structurelint` section is present without it. The Config Wizard writes a starter `structure` layout that accepts any tree so enabling Structurelint works immediately; replace it with your own layout to get findings. Every QoQ tool automatically excludes `.qoq/`, so you do not need to add it to `ignorePatterns`. See the [Structurelint rules](https://structurelint.adamczyk.ovh/docs/rules) page for the full `structure`/`rules` syntax and worked examples.

## Skillslint

Lints your [agent skills](https://skillslint.adamczyk.ovh/docs/qoq) (`SKILL.md` files) as part of the pipeline — markdown prose quality plus structured quality scoring. It runs only when a `skillslint` section is present **and** `@ladamczyk/skillslint` is installed; omit the section to disable it (unconfigured runs omit it from the summary unless you name `qoq skillslint` explicitly). The [Config Wizard](./installation.md) adds the section and installs the package when you opt into agent-skills linting.

```js
{
  skillslint: {
    path: './skills', // directory of skill subdirectories (default ./skills)
    threshold: 70,    // overall quality floor 0–100, used when no per-category floors are set
    ignored: [],      // skill directory names to skip
    overall: 80,      // optional per-category score floors (0–100)
    structure: 80,
    clarity: 80,
    specificity: 80,
    advanced: 80,
  },
}
```

Only `path` is required; everything else falls back to Skillslint's own defaults. `qoq --fix` forwards `--fix` so Skillslint auto-corrects what textlint can resolve. See the [Skillslint scoring](https://skillslint.adamczyk.ovh/docs/scoring) page for the scoring categories and bundled rules.

## Justify-disable

Checks that lint-disable comments carry a justification, via [Justify-disable](https://justify-disable.adamczyk.ovh/docs/qoq). It runs only when a `justifyDisable` section is present with `severity` set to `warn` or `error`; omit the section, or leave `severity` at `'off'`, to disable it (unconfigured runs omit it from the summary unless you name `qoq justify-disable` explicitly). It is backed by the optional peer `@ladamczyk/justify-disable`, which the [Config Wizard](./installation.md) installs, and writes the section for, only when you choose `warn` or `error`.

Each disable directive needs a written `@todo` reason directly above it, which can expire on a date or version; see [how Justify-disable compares with ESLint's and Stylelint's own options](https://justify-disable.adamczyk.ovh/docs/alternatives).

```js
{
  justifyDisable: {
    severity: 'warn', // 'warn' | 'error' | 'off' (default)
  },
}
```

- `severity` applies to the package's `missingReason`, `expired` and `invalidCondition` rules; `missingDate` stays off.
- The scan covers files matched by a `lint` entry's `files`/`ignores` (ESLint's default `**/*.{js,mjs,cjs}` when an entry has none), or by the stylelint glob, limited to the extensions the package assigns to each tool. `staged` filters the staged paths the same way.
- Under `lint.engine: 'oxlint'`, `@ladamczyk/justify-disable` (v1.1.0+) checks both `oxlint-disable` and `eslint-disable` comments (because generated Oxlint configs set `respectEslintDisableDirectives: true`).
- Outside a git repository it prints a warning and passes.
- `--skip-justify-disable` skips it for one run. `--json` writes `justify-disable-report.json`. A failed run suggests `/qoq fix`.

## Scan

`qoq scan` checks the dependencies in `package-lock.json` for known vulnerabilities, using OSV.dev (`api.osv.dev`, no key) by default. It is on-demand only: it never runs as part of `--check`, `--fix` or `staged`, and has no `--skip-*` flag.

```bash
qoq scan [--json] [--output <path>] [--timeout <ms>] [--production] [--graph] [--silent]
```

- `--json` writes `scan-report.json` (`{ status, reason?, adapter, findings[] }`) to `--output`, default `.qoq/reports`. qoq adds two fields from `package-lock.json` to each finding, overwriting anything the adapter set:
  - `dev` — `true` when every installed copy is dev-only.
  - `via` — one `{ manifest, direct, parent? }` per distinct way the package is installed. `manifest` is the `package.json` (root or workspace) that declares `direct`, and `parent` is the package that requires the vulnerable one, omitted when the vulnerable package is itself `direct`. These are the same chains `--graph` draws, as data.
- `--timeout` overrides `scan.timeout`.
- `--production` scans production dependencies only.
- `--graph` prints each vulnerable `name@version` as an inverted tree of the packages that pull it in, up to the `package.json` that declares each chain. Built from `package-lock.json` alone — no network, no `npm ls`.
- `--silent` suppresses the status line on the console.

```js
{
  scan: {
    adapter, // { name, scan(deps, { signal }) } — defaults to OSV.dev
    timeout: 10000, // milliseconds (default 10000)
    failOn: 'high', // 'low' | 'moderate' | 'high' | 'critical' | 'none' (default 'high')
  },
}
```

Limits:

- **Lockfile only.** Reads `package-lock.json` (`lockfileVersion` ≥ 2) from the current directory — no pnpm, yarn or shrinkwrap. Inside a workspace member there is no lockfile, so the scan reports `skipped (no package-lock.json)`.
- **Registry only.** Only packages resolved from `https://registry.npmjs.org/` are sent to the scanner; private registry names never leave the machine.
- **Proxy.** Node's `fetch` ignores `HTTPS_PROXY`, so behind a proxy the default OSV scan reports `inconclusive` and exits `0`.
- **Exit codes.** Exit `1` only for a complete scan with a finding at or above `failOn` (unrated advisories count as `critical`). `skipped` and `inconclusive` always exit `0`.

The `IScanAdapter` and `IScanFinding` types are exported from `@ladamczyk/qoq-cli`, so you can swap OSV.dev for your own source. The adapter only returns `{ findings, complete, reason? }`; reading the lockfile, the timeout, sorting, the table, `--graph`, the JSON report and the exit code stay with qoq.

## Config health check

Every run (`qoq --check`, `qoq staged`, `qoq --fix`) also performs an in-process self-check of your `qoq.config.js`: it warns about entries that are redundant because they merely restate a tool default (e.g. `jscpd.threshold: 2`, `lint.engine: 'eslint'`, `format.engine: 'oxfmt'`, `periodic.every: 14`) or a rule already declared in the `qoq-eslint-v9-*` or `qoq-oxlint-*` template a `lint` entry extends. It never fails the run — it only prints warnings — and there is no config section to enable or disable it.

```
Config health check found 2 redundant entries:
  • jscpd.threshold = 2 — matches the tool default
  • lint.configs[0].rules.no-console = "warn" — already set in qoq-eslint-v9-ts base config
```

Use `--silent` to suppress it along with the rest of QoQ's console output.
