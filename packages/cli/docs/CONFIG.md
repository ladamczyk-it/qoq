# General settings

The config can be `qoq.config.{js,ts,mjs,cjs}`, and every field is optional. In TypeScript, use the exported `QoqConfig` type:

```ts
import type { QoqConfig } from '@ladamczyk/qoq-cli';

export default {
  srcPath: './src',
} satisfies QoqConfig;
```

Node's type stripping loads `qoq.config.ts` directly, so use erasable syntax only: no `enum`, `namespace` or parameter properties. Without `"type": "module"` in `package.json`, Node prints a `MODULE_TYPELESS_PACKAGE_JSON` warning.

General settings:

- `srcPath` (default to `./src`) that is used as a fallback to tools execution.
- `configType` – `'ESM'` or `'CJS'`. Overrides the format otherwise detected from `package.json`'s `type` field. The wizard doesn't offer it.
- `stats` – consent for anonymous usage stats. Asked once, at the end of `qoq --init` or on the first interactive run without this key, and written back here. When `true`, each run POSTs `{ tool: 'qoq', options: [...] }` to `https://stats.adamczyk.ovh`, or, when that POST doesn't land, fetches `https://adamczyk.ovh/img/stats/pixel.png` with the same two values in its query string. `options` holds only the value-less flags typed on that run (`--check`, `--fix`, …). Code, file names, paths, config contents, findings, project names and anything identifying you or your machine are never sent.
- `learning` (default `true`) – lets the `qoq` skill offer to file its retro's planning and skill lessons, and problems in experimental skill features, as issues on `ladamczyk-it/qoq`, separate from `stats`; the CLI never reads it. Each issue is previewed in full and only the ones you pick are posted, under your GitHub name. `false` stops any attempt: nothing is searched, shown or filed. Code lessons are never filed.
- `prLines` – changed lines per pull request that `/qoq execute` opens while a plan runs, `1000` by default. `false` turns the pull requests off. Needs `gh` ≥ 2.90.0 and the `gh-stack` extension.
- `hints` (default `true`) – set to `false` to hide the `qoq` skill hint that interactive runs, `qoq scan` and `--init` print at the end. After findings it names the matching command: Lint (ESLint/Oxlint) or Stylelint findings `--fix` can't resolve, or Knip/Structurelint/Justify-disable findings → `/qoq fix`; JSCPD → `/qoq refactor`; outdated or deprecated dependencies, or scan vulnerabilities → `/qoq bump`. The hint is never printed in CI, under `staged`, `--silent` or `--warmup`, when output is piped, inside Claude Code, or once the skill is installed.
- `future` – opt-ins for experimental features, all off by default. The CLI acts on none of them; the `qoq` skill reads them through `qoq config --json`, which prints the config as every run resolves it, so a commented-out key is off.
  - `unstable_skill_docs` – set to `true` to have `/qoq execute` document every delivered milestone (JSDoc, `./docs`, README `Contents`), as if it were run with `--docs`.
  - `unstable_skill_bump_with_scan` – set to `true` to have `/qoq bump` also plan fixes for known vulnerabilities from `qoq scan`, as if it were run with `--scan`.
  - `unstable_skill_diagrams` – set to `true` to have `qoq-artist` draw validated Mermaid charts: into the plan before approval in `/qoq plan` and `/qoq replan`, and into each milestone's docs in `/qoq execute` when docs are on too, as if run with `--diagrams`. Standalone `/qoq mermaid` needs no switch.
  - `unstable_skill_plan_jira`, `unstable_skill_plan_linear`, `unstable_skill_plan_trello` – set to `true` to allow `/qoq plan --tool jira|linear|trello` to raise the approved plan in that tracker, and `/qoq execute --source jira|linear|trello` to import a milestone from it. Unlike the others, the flag alone is not enough: without the matching switch the run stops before it starts, because only `local` is tested.
  - `unstable_skill_agy_sheriff`, `unstable_skill_agy_review` – set to `true` to have `qoq-sheriff` and `qoq-reviewer` run on Antigravity (`agy`) instead of Claude, in `/qoq sheriff`, `/qoq review` and every `/qoq execute` milestone, as if run with `--agy`. The agent's own file is `agy`'s instructions; any return that doesn't validate falls back to the Claude agent, so a gate never skips. `agy` is used only when `agy --version` runs and its `permissions.allow` in `~/.gemini/antigravity-cli/settings.json` holds read-only commands only.
  - `unstable_skill_agy_test_advisor` – set to `true` to have `/qoq execute` run `qoq-test-advisor`, which suggests the cases a ticket's tests should cover, on `agy`. There is no flag for it. Any return that doesn't validate falls back to the Claude agent.
  - `unstable_skill_agy_explore`, `unstable_skill_agy_architect` – set to `true` to have `/qoq plan` and `/qoq replan` run Explore on `agy`, and have `agy` propose the design for `qoq-architect` to verify on Claude, as if run with `--agy`. Any return that doesn't validate falls back to the Claude agent.
  - `unstable_skill_agy_transport` – `'acp'` (default) or `'ipc'`: how the skill drives `agy` for the roles above. `acp` runs `agy acp` (Agent Client Protocol over stdio), one process per call; `ipc` runs `agy -p` behind the bridge daemon, with the same validation and fallback, so the two can be compared. If `agy acp --help` fails, the run uses `ipc` with one line.
- `configPaths` via:

```js
{
    configPaths: {
        lint: '/eslint.config.js', // or '/oxlint.config.ts' for oxlint
        format: '/oxfmt.config.ts', // or '/.prettierrc' for prettier
        stylelint: '/stylelint.config.js',
    }
}
```

where every entry has defaults matching its active engine above, and any override needs to start with a leading slash `/` that is translated to `${process.cwd()}/`.

Let's say You execute `qoq --check` in project root path and your lint config is in `configs` dir with name `eslint.config.local.js` — override should be then `/configs/eslint.config.local.js`.

# Periodic tools

Periodic tools are opt-in checks that run at most once per period rather than on every run. The shipped tools are:

- `outdated` flags outdated, deprecated and stale dependencies via `@ladamczyk/outdated`.
- `check-engine` checks the `engines.node` settings of your dependencies and reports suggestions or errors, via `@ladamczyk/check-engine`.
- `check-target` suggests the latest safe TypeScript target from Browserslist coverage, threshold and engine support, via `@ladamczyk/check-target`. It needs a browserslist config to say anything.

```js
{
  periodic: {
    every: 14,
    tools: ['outdated'],
  }
}
```

where:

- `every` is a whole number of days between runs. Defaults to `14`. Set `0` to run the tools on every full run.
- `tools` lists the periodic tools to enable: `outdated`, `check-engine`, `check-target`. Absent or `[]` means no periodic tool runs.

Periodic tools are advisory: a failed check, such as an offline registry, shows `skipped: check failed: <message>` in the run summary, writes no lock and never changes the exit code. A tool that isn't due shows `skipped: not due`. They run on full runs only (`qoq --check`, `qoq --fix`), and `qoq staged` never runs them. A check run starts them in the first wave beside Knip, and the Selfcheck runs after every tool has settled. Under `--fix`, only `outdated` stays in that wave: `check-engine` and `check-target` wait for `format`, since `--fix` may rewrite the `package.json` and `tsconfig.json` they read.

- `--skip-outdated`, `--skip-check-engine` and `--skip-check-target` skip that tool for one run. The default command and `staged` all accept them.
- `check-engine` and `check-target` are optional peers: install each one you enable with `npm i -D @ladamczyk/check-engine` or `npm i -D @ladamczyk/check-target`. An enabled tool whose package isn't installed shows `crashed` with the install command in its reason (`npm i -D @ladamczyk/check-engine`), whether or not it is due, and the run exits 2 once every other tool has finished.
- `check-target` needs a browserslist config in the project to say anything.
- `qoq outdated` runs the tool now, ignoring `every` and leaving the lock untouched. Naming tools on the command line is a strict filter: `qoq lint` never runs an enabled `outdated`.
- Each tool's lock is `node_modules/@ladamczyk/qoq-cli/bin/.<tool>-lock` (e.g. `.outdated-lock`), and its mtime decides when the tool is due. A reinstall wipes it, so the next full run runs the tool again.
- The retired npm skip flag and the old `npm` config block are both refused with exit 2 (pointing to `--skip-outdated` and `periodic.tools` respectively).

<a id="prettier"></a>

# Format

The `format` tool checks, or with `--fix` rewrites, formatting. Configure the engine via:

```js
{
    format: {
        engine: 'oxfmt', // or 'prettier'
        sources: [...]
    }
}
```

where:

- `engine` is optional. Allowed values are `'oxfmt'` (default) and `'prettier'`.
- `sources` is `string[]` that holds paths to format. Defaults to `[${srcPath}]`.

`--skip-format` skips it for one run. `--json` writes `format-report.json`. The IDE config path is set through `configPaths.format`, which defaults to `/.prettierrc` for Prettier and `/oxfmt.config.ts` for oxfmt. `qoq --init` asks which formatter to use, then installs `@ladamczyk/qoq-prettier` or, for oxfmt, `@ladamczyk/qoq-oxfmt` and `oxfmt`, and writes `.prettierrc` or `oxfmt.config.ts` to match.

Both engines respect `.prettierignore`. oxfmt also reads `ignorePatterns` from `oxfmt.config.ts`.

Oxfmt config file:

- In a project with `"type": "commonjs"` in `package.json`, `oxfmt.config.ts` must use `require` and `module.exports`.
- In a project with `"type": "module"`, it must use `import`.
- `sources` and staged files must be inside the working directory.

Oxfmt runs through its JS API (`format()`), which differs from Oxfmt's CLI in a few ways:

- `.editorconfig` is not read (excluded for now).
- `.jsonc` configs (comments or trailing commas) are not supported (excluded for now); use `.ts`/`.js`/`.mjs`/`.cjs` or strict `.json`.
- `associations` is not supported by `format()` in Oxfmt `0.85.0` and fails the run if non-empty.

Switching engine by hand means editing `format.engine`, then installing the new engine's packages yourself: `npm i -D @ladamczyk/qoq-oxfmt oxfmt@0.85.0` for oxfmt, `npm i -D @ladamczyk/qoq-prettier` for Prettier. Then create the matching config file.

Oxfmt has no JSON sorting, so `@ladamczyk/qoq-prettier-with-json-sort` is only an option for Prettier. Oxfmt is 0.x, so its options and output can change between minor versions.

## Upgrading from the `prettier` key

A run stops with exit 2 and one of these messages:

- "`prettier` was renamed: use `format: { engine: 'prettier', sources }`."
- "`configPaths.prettier` was renamed to `configPaths.format`."
- "Invalid `format.engine`: "x". Allowed values: prettier, oxfmt."
- "`--skip-prettier` was removed: use `--skip-format`."
- "`prettier` was renamed to `format`." (for `qoq prettier`)

`@ladamczyk/qoq-prettier-with-json-sort` is deprecated, and a run whose Prettier config names it prints: "`@ladamczyk/qoq-prettier-with-json-sort` is deprecated: use `@ladamczyk/qoq-prettier`."

The report was named `prettier-report.json` before CLI 8. A `qoq` skill older than the one shipped with CLI 8 doesn't read `format-report.json`, so it misses format findings: update the skill together with the CLI.

# JSCPD

JSCPD execution can be configured via:

```js
{
    jscpd: {
        format: [...],
        ignore: [...],
        threshold: 2
    }
}
```

where:

- `format` described in [source docs](https://github.com/kucherenko/jscpd/tree/master/apps/jscpd#format)
- `ignore` described in [source docs](https://github.com/kucherenko/jscpd/tree/master/apps/jscpd#ignore)
- `threshold` described in [source docs](https://github.com/kucherenko/jscpd/tree/master/apps/jscpd#threshold), default to `2`

# Knip

Knip execution can be configured via:

```js
{
    knip: {
        entry: [...],
        project: [...],
        ignore: [...],
        ignoreDependencies: [...],
        ignoreBinaries: [...],
        workspaces: { website: {} }
    }
}
```

where:

- `entry` described in [source docs](https://knip.dev/reference/configuration#entry), defaults to `[${srcPath}/{index,cli,main,root}.{ts,tsx,js,jsx}]` (file extensions are retreived from installed qoq modules)
- `project` described in [source docs](https://knip.dev/reference/configuration#project-1), defaults to `[${srcPath}/**/*.{ts,tsx,js,jsx}]` (file extensions are retreived from installed qoq modules)
- `ignore` described in [source docs](https://knip.dev/reference/configuration#ignore)
- `ignoreDependencies` described in [source docs](https://knip.dev/reference/configuration#ignoredependencies), defaults to `['@ladamczyk/*']`
- `ignoreBinaries` described in [source docs](https://knip.dev/reference/configuration#ignorebinaries)
- `ignoreFiles`, `ignoreMembers` and `ignoreUnresolved` are passed to Knip's [options of the same name](https://knip.dev/reference/configuration), and default to `[]`
- `workspaces` – extra Knip [workspaces](https://knip.dev/features/monorepos-and-workspaces), passed to Knip's config verbatim. Use it for a nested package with its own `package.json` that isn't an npm workspace, such as a docs site in `website/`: Knip then checks that directory's dependencies against its own `package.json`, and stops counting its files as the root's. Each value is a Knip workspace config (`entry`, `project`, `ignoreDependencies`, …); `{}` leaves it to Knip's plugins. When it's set and the repo has no npm `workspaces`, `entry` and `project` move under the root workspace `"."`; with npm `workspaces`, these entries are merged over them

<a id="eslint"></a>

# Lint

The `lint` tool checks, or with `--fix` auto-fixes, code with **ESLint** (default) or **Oxlint**. Configure the engine and configs via:

```js
{
    lint: {
        engine: 'eslint', // default; or 'oxlint'
        configs: [
            {
                template: 'qoq-eslint-v9-ts', // or 'qoq-oxlint-ts' for oxlint
                files: ['packages/**/src/**/*.ts'],
                ignores: ['**/*.spec.ts'],
            },
            {
                template: 'qoq-eslint-v9-ts-vitest', // or 'qoq-oxlint-ts-vitest' for oxlint
                files: ['packages/**/src/**/*.spec.ts'],
                ignores: [],
            },
        ],
    }
}
```

where:

- `engine` is optional. Allowed values are `'eslint'` (default) and `'oxlint'`.
- `configs` holds config entries. For ESLint, each entry is a standard [ESLint flat config object](https://eslint.org/docs/latest/use/configure/configuration-files#configuration-objects) with an optional `template` naming a `@ladamczyk/qoq-eslint-v9-*` package (unscoped). For Oxlint, each entry becomes one override in the generated `oxlint.config.{mjs,cjs}`, with an optional `template` naming a `@ladamczyk/qoq-oxlint-*` package (unscoped, pinned to `oxlint@1.100.0`).

Both engines have the same presets, so `qoq-eslint-v9-ts-vitest` becomes `qoq-oxlint-ts-vitest`. The name says what a preset includes, and one entry per set of files is enough:

| Files                  | JavaScript                     | TypeScript                     |
| ---------------------- | ------------------------------ | ------------------------------ |
| Source                 | `js`                           | `ts`                           |
| React                  | `js-react`                     | `ts-react`                     |
| Tests                  | `js-jest`, `js-vitest`         | `ts-jest`, `ts-vitest`         |
| Tests, Testing Library | `js-jest-rtl`, `js-vitest-rtl` | `ts-jest-rtl`, `ts-vitest-rtl` |

When several entries match a file, the later one wins per rule.

`--skip-lint` skips it for one run. `--json` writes `lint-report.json`. The IDE config path is set through `configPaths.lint`, which defaults to `/eslint.config.js` for ESLint and `/oxlint.config.ts` for Oxlint.

> **Oxlint caveats:** `OxlintExecutor` spawns the `oxlint` binary without a cache and ignores `--fix` when `--json` is passed. Each preset covers this much of what its ESLint namesake enables, inherited rules included: `js` 97.5%, `ts` 97.9%, `js-react` 88.3%, `ts-react` 89.8%, and the test presets 97.8% to 98.0%. Each `@ladamczyk/qoq-oxlint-*` README lists the omitted rules.

## Upgrading from the first Oxlint layers

`qoq-oxlint-react`, `-jest`, `-vitest` and `-rtl` were replaced by presets named like the ESLint ones. A run that still finds one stops with exit 2 and names the replacement:

- "`qoq-oxlint-vitest` was replaced: use `qoq-oxlint-js-vitest` or `qoq-oxlint-ts-vitest`, which already include the layers they build on."

Install the new package, rename the `template`, and drop the `qoq-oxlint-js` and `qoq-oxlint-ts` entries that covered the same files.

## Upgrading from the `eslint` key

A run stops with exit 2 and one of these messages:

- "`eslint` was renamed: use `lint: { engine: 'eslint', configs }`."
- "`configPaths.eslint` was renamed to `configPaths.lint`."
- "Invalid `lint.engine`: "x". Allowed values: eslint, oxlint."
- "`--skip-eslint` was removed: use `--skip-lint`."
- "`eslint` was renamed to `lint`." (for `qoq eslint`)

The report was named `eslint-report.json` before CLI 8. Update the `qoq` skill alongside CLI 8 so both agree on `lint-report.json` and `format-report.json`.

# Stylelint

**Optional check.** Stylelint runs only when a `stylelint` block is present in `qoq.config.js`; omit the block entirely to disable it. The orchestrator ships two compliant templates, [@ladamczyk/qoq-stylelint-css](https://www.npmjs.com/package/@ladamczyk/qoq-stylelint-css) and [@ladamczyk/qoq-stylelint-scss](https://www.npmjs.com/package/@ladamczyk/qoq-stylelint-scss); the wizard installs the one you pick.

Requires standard [configuration object](https://stylelint.io/user-guide/configure) but You can extend QoQ templates via `template` prop in each config where value is valid [@ladamczyk/qoq-stylelint-\*](https://www.npmjs.com/search?q=%40ladamczyk%2Fqoq-stylelint-) package eg:

```js
{
    stylelint: {
        strict: false,
        template: 'qoq-stylelint-css', // or 'qoq-stylelint-scss'
        ...
    }
}
```

where:

- `template` is a valid `@ladamczyk/qoq-stylelint-*` package — `qoq-stylelint-css` or `qoq-stylelint-scss`.
- `strict` is `boolean`; when `true` the check fails on warnings (not only errors). Defaults to `false`.

# Structurelint

**Optional check.** Structurelint validates a project's file/folder structure against rules you define, and runs only when a `structurelint` block is present in `qoq.config.js`; omit the block entirely to disable it. It is backed by the compliant [@ladamczyk/structurelint](https://www.npmjs.com/package/@ladamczyk/structurelint) package, which the wizard installs when you enable it. The `structurelint` block mirrors structurelint's own config shape directly — no separate `structure.config.*` file is read.

```js
{
    structurelint: {
        structureRoot: '.',
        structure: [{ name: 'src', children: [] }],
    }
}
```

where:

- `structure` is required to get any validation — an array describing the expected file/folder structure.
- `structureRoot` is `string` overriding the root folder to validate. Defaults to `.`.
- `rules` and `ignorePatterns` are also supported, mirroring `@ladamczyk/structurelint`'s own config shape.

The wizard writes a starter `structure` that accepts any tree. Replace it with your own layout to get findings.

# Skillslint

**Optional check.** Skillslint lints Claude Code skill documentation (textlint-based) and runs only when a `skillslint` block is present in `qoq.config.js`; omit the block entirely to disable it. It is backed by the compliant [@ladamczyk/skillslint](https://www.npmjs.com/package/@ladamczyk/skillslint) package, which the wizard installs when you enable it.

```js
{
    skillslint: {
        path: './skills',
    }
}
```

where:

- `path` is `string` pointing at the directory of skill docs to lint. Defaults to `./skills`.

# Justify-disable

**Optional check.** Justify-disable checks that lint-disable comments carry a justification. It runs only when a `justifyDisable` block is present in `qoq.config.js` with `severity` set to `warn` or `error`; omit the block entirely, or leave `severity` at `'off'`, to disable it. It is backed by the optional peer [@ladamczyk/justify-disable](https://www.npmjs.com/package/@ladamczyk/justify-disable), which the wizard installs, and writes the block for, only when you choose `warn` or `error`.

```js
{
    justifyDisable: {
        severity: 'warn',
    }
}
```

where:

- `severity` is `'warn' | 'error' | 'off'`, default `'off'` (no scan). It applies to the package's `missingReason`, `expired` and `invalidCondition` rules; `missingDate` stays off.
- The scan covers files matched by a `lint` entry's `files`/`ignores` (ESLint's default `**/*.{js,mjs,cjs}` when an entry has none), or by the stylelint glob, limited to the extensions the package assigns to each tool. `staged` filters the staged paths the same way.
- When `lint.engine` is `'oxlint'`, `@ladamczyk/justify-disable` (v1.1.0+) checks both `oxlint-disable` and `eslint-disable` comments (because QoQ's generated Oxlint config enables `respectEslintDisableDirectives: true`).
- Outside a git repository it shows `skipped: needs a git repository`.
- `--skip-justify-disable` skips it for one run. `--json` writes `justify-disable-report.json`. A failed run suggests `/qoq fix`.

# Scan

`qoq scan` checks `package-lock.json` dependencies for known vulnerabilities. It is on-demand only: it never runs as part of `--check`, `--fix` or `staged`, and has no `--skip-*` flag.

```bash
qoq scan [--json] [--output <path>] [--timeout <ms>] [--production] [--graph] [--silent]
```

- `--json` writes `scan-report.json` (`{ status, reason?, adapter, findings[] }`) to `--output`, default `.qoq/reports`. qoq adds two fields from `package-lock.json` to each finding, overwriting anything the adapter set:
  - `dev`: `true` when every installed copy is dev-only.
  - `via`: one `{ manifest, direct, parent? }` per distinct way the package is installed. `manifest` is the `package.json` (root or workspace) that declares `direct`, and `parent` is the package that requires the vulnerable one. `parent` is omitted when the vulnerable package is itself `direct`. These are the same chains `--graph` draws, as data.
- `--timeout` overrides `scan.timeout`.
- `--production` scans production dependencies only.
- `--graph` prints, under the table, each vulnerable `name@version` as an inverted tree of the packages that pull it in, up to the `package.json` (root or workspace) and dependency field that declares each chain. A package already expanded prints `(see above)`; a loop prints `(cycle)`. Built from `package-lock.json` alone — no network, no `npm ls`.
- `--silent` suppresses the status line on the console.

Limits:

- **Lockfile only.** Reads `package-lock.json` (`lockfileVersion` ≥ 2) from the current directory. No pnpm, yarn or shrinkwrap. Inside a workspace member there is no lockfile, so the scan reports `skipped (no package-lock.json)`.
- **Registry only.** Only packages resolved from `https://registry.npmjs.org/` are sent to the scanner. Private registry names never leave the machine. Entries with no `version` are skipped.
- **Proxy.** Node's `fetch` ignores `HTTPS_PROXY`, so behind a proxy the default OSV scan reports `inconclusive` (`<fetch error>` or `timeout after Nms`) and exits `0`.
- **Exit codes.** Exit `1` only for a complete scan with a finding at or above `failOn`. `skipped` and `inconclusive` always exit `0`.

Configured via a top-level `scan` block:

- `adapter` — `{ name, scan(deps, { signal }) }`. Defaults to OSV.dev (`api.osv.dev`, no key).
- `timeout` — milliseconds, default `10000`.
- `failOn` — `low`, `moderate`, `high`, `critical` or `none`, default `high`. Unrated advisories count as `critical`.

## Writing your own adapter

An adapter swaps OSV.dev for any other source, such as an internal audit service or a commercial API. Everything outside `scan()` stays with qoq: reading the lockfile, the timeout, sorting, the table, `--graph`, the JSON report and the exit code.

**1. Take the dependencies.** `scan(deps, { signal })` receives `IScanDependency[]`:

| field     | type      | notes                                             |
| --------- | --------- | ------------------------------------------------- |
| `name`    | `string`  | real package name; aliases are already resolved   |
| `version` | `string`  | exact installed version                           |
| `dev`     | `boolean` | `true` only when every installed copy is dev-only |

The list is already deduplicated by `name@version` and holds only packages from `https://registry.npmjs.org/`. Under `--production`, dev-only packages are already filtered out.

**2. Query your source, passing `signal` to every request.** The signal aborts at `timeout`. qoq then waits 1s for the adapter to settle and returns a partial result. If nothing comes back, the run reports `skipped (timeout after Nms)`.

**3. Map each advisory to an `IScanFinding`.** Each package × advisory pair is one finding:

| field        | type     | notes                                                                                                                     |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `package`    | `string` | must match a `deps[].name` so `--graph` can find it                                                                       |
| `version`    | `string` | must match the dependency's `version`                                                                                     |
| `id`         | `string` | advisory ID shown in the table, e.g. `GHSA-…` or `CVE-…`                                                                  |
| `severity`   | `string` | `low`, `moderate` (or `medium`), `high`, `critical`; anything else becomes `unknown`, which `failOn` treats as `critical` |
| `fixVersion` | `string` | optional; lowest version that fixes it, shown in the `fix` column                                                         |
| `url`        | `string` | optional; links the `ID` cell (OSC 8 hyperlink, only when colour is on) and is kept in `scan-report.json`                 |

A missing optional field shows `-`, and a non-string value is dropped. Sorting, critical → high → moderate → low → unknown, happens after the adapter returns.

**4. Resolve `{ findings, complete, reason? }`.**

- `complete: true`: every dependency was checked, giving status `clean` or `findings`.
- `complete: false` plus a `reason`: some queries failed. Return what you have; the run reports `inconclusive (<reason>)`, still prints the partial findings and exits `0`.

A throw becomes `skipped (<error message>)`, and a result without a `findings` array becomes `skipped (adapter returned an invalid result)`. Both exit `0`, so a broken scanner never blocks a run. Only a complete scan with a finding at or above `failOn` exits `1`.

**5. Register it** in the top-level `scan` block of `qoq.config.js`. The types are exported from `@ladamczyk/qoq-cli`:

```ts
import type { IScanAdapter, IScanFinding, QoqConfig } from '@ladamczyk/qoq-cli';

const adapter: IScanAdapter = {
  name: 'internal-audit', // written as `adapter` in scan-report.json
  async scan(deps, { signal }) {
    const res = await fetch('https://audit.example.com/query', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(deps.map(({ name, version }) => ({ name, version }))),
      signal,
    });
    if (!res.ok) {
      return { findings: [], complete: false, reason: `HTTP ${res.status}` };
    }
    const advisories = (await res.json()) as {
      pkg: string;
      ver: string;
      id: string;
      level: string;
      fixed?: string;
    }[];
    const findings: IScanFinding[] = advisories.map((a) => ({
      package: a.pkg,
      version: a.ver,
      id: a.id,
      severity: a.level as IScanFinding['severity'],
      ...(a.fixed && { fixVersion: a.fixed }),
      url: `https://audit.example.com/advisories/${encodeURIComponent(a.id)}`,
    }));
    return { findings, complete: true };
  },
};

export default {
  scan: {
    adapter,
    timeout: 20000,
    failOn: 'moderate',
  },
} satisfies QoqConfig;
```

**6. Check it.** Run `qoq scan --json --graph`. Every finding should show in the table, every one should have a tree under `--graph` (a finding with no tree means its `package`/`version` doesn't match a dependency), and `bin/report/scan-report.json` should name your adapter.

Status line: `scan: clean`, `scan: 1 finding` / `scan: N findings`, `scan: skipped (<reason>)` or `scan: inconclusive (<reason>)`.
