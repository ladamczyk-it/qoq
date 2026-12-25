# CLAUDE.md

Consumer-facing docs: `README.md` (commands, flags, generated files) and `docs/CONFIG.md` (`qoq.config.js` schema). Both ship in the package.

## Commands

```bash
npm run build # Rolldown bundle + tsc declarations → ./bin
npm run dev   # Build and run locally
npm test      # from the repo root — no per-package test script
npm run typecheck # from the repo root; Vitest does not typecheck specs
```

A script written to prove something is typechecked, and its exit code read, before its output is quoted as evidence.

## Internal architecture

**Config flow** (two directions):

- _Wizard / write_: `getPrompts()` → `getConfigFromModules()` → writes `qoq.config.js` (omits defaults)
- _Runtime / read_: `getModulesFromConfig()` → reads `qoq.config.js`, fills in all defaults → `execute()`

Each tool is a pair of classes in `src/modules/<tool>/`:

- `*ConfigHandler extends AbstractConfigHandler` — wizard prompts and config (de)serialization. Listed in run order by `getHandlersBySequence()` in `src/modules/index.ts`; the caller iterates that array. Handlers don't delegate to one another — they all read and write the one shared `modulesConfig`/`config` pair, so the array is built once per flow and reused across the three passes.
- `*Executor extends AbstractExecutor` (via `AbstractApiExecutor`) — implements `getCommandName()` and `prepare()` (writes the tool's generated config file into `bin/`). The base `AbstractExecutor.run()` handles caching, timing, and the warmup shortcut; `execute()` is abstract, left to the mid-level base or the leaf class.

Tool executors extend the one mid-level base, `AbstractApiExecutor` (`BasicExecutor`, the self-check, extends `AbstractExecutor` directly):

- `AbstractApiExecutor` — drives the tool's JS API (`getCommandArgs()` returns `[]`). Used by Knip, JSCPD, Scan, Skillslint, Structurelint and Justify-disable; `AbstractPeriodicExecutor` extends it for the periodic tools (`OutdatedExecutor`, `CheckEngineExecutor` and `CheckTargetExecutor` today). `writeReport()` for `--json` lives on `AbstractExecutor`, since every executor writes the same `<tool>-report.json` convention that `skills/qoq/scripts/summarize.mjs` parses.
- `AbstractApiWithProgressExecutor extends AbstractApiExecutor` — adds live per-file progress (`showProgress()`/`printProgress()`/`clearProgress()`/`finishProgress()`) for API-driven tools that stream over many files: ESLint, Oxlint, Oxfmt, Prettier, Stylelint. None of these tools' JS APIs expose a public per-file callback, so each subclass feeds progress from whatever hook it can get — Prettier loops over files itself; ESLint/Stylelint inject an internal `qoq-internal/file-progress` rule/plugin purely to observe the filename as it's processed.

The `format` tool lives in `src/modules/format/`; `findFormatError.ts` holds its config stops, and its report is `format-report.json`. `format.engine` defaults to `'oxfmt'` (`OxfmtExecutor`) and can be set to `'prettier'` (`PrettierExecutor`). Both extend `AbstractApiWithProgressExecutor` and drive their tool's JS API via runtime dynamic `import()` (so each resolves from the consumer's on-demand install; both are kept external in `rolldown.config.js`). Under `--json` each also collects offending files into a lean report via `writeReport()`, and prints the same output as a plain run.

`SkillslintExecutor`, `StructurelintExecutor` and `JustifyDisableExecutor` (all `AbstractApiExecutor`) spawn no binary either — they override `execute()` to call `@ladamczyk/skillslint`'s `lint()` + `format()` and `@ladamczyk/structurelint`'s `validate()` + `format()` and `@ladamczyk/justify-disable`'s `lint()` + `format()` JS APIs, dynamically imported for the same reason as Prettier. `format()` returns each tool's CLI console output verbatim. Under `--json` it is printed too, and each tool also writes its own `<tool>-report.json` (`skillslint-report.json`, `structurelint-report.json`, `justify-disable-report.json`) via `writeReport()`. The `structurelint` block in `qoq.config.js` mirrors structurelint's own config shape directly — no separate `structure.config.*` file is read.

`execute()` in `src/modules/index.ts` builds the tool DAG with `buildToolDag` (`runner/dagScheduler.ts`) and runs it with `runDag` over a `WorkerPool` (`runner/workerPool.ts`), sized by `resolvePoolSize` from `--concurrency`. A node starts once every dependency has settled, never more than `poolSize` run at once, and a crashed dependency skips its dependents transitively without running them. Each tool runs in a worker, which builds its executor with `createExecutor` (`runner/toolRegistry.ts`). `selectTool` decides which nodes run: a periodic tool has no node unless it is listed in `periodic.tools` or named, and never on `staged`; a skip flag, an unnamed tool under `qoq [tools...]` or a missing config block gives the skip reason. `BasicExecutor` runs on the main thread after the pool settles, unconditionally, since it is the self-check rather than a tool. `execute()` also takes an optional `tools?: string[]` fourth argument — when present, only executors whose name is in the list run. This powers `qoq [tools...]`. `qoq scan` (`src/modules/scan/`) is deliberately not a tool node: `scan()` in `src/modules/index.ts` drives `ScanExecutor` directly, so no check flow runs it.

**Interactive view.** `selectRunMode` (`runner/types.ts`) returns `'ink'` when both stdin and stdout are TTYs, outside CI, `staged` and the silent flags; `execute()` then calls `mountInk` in `src/modules/index.ts`. The view is `runner/inkReporter.ts`, which `mountInk` imports dynamically; its key reducer and focus, open-row and 20-line tail state live in `runner/accordionState.ts`, and `runner/accordionView.ts` renders them. `ink` and `react` are imported only in `'ink'` mode, and only via `React.createElement` in `.ts` files, never `.tsx`. `rolldown.config.js` sets `codeSplitting: false`, which keeps the lazily imported `inkReporter.ts` inside `bin/qoq.js`, because a separate chunk isn't in `package.json#files`.

Ctrl+C reaches `useInput` as a key (`exitOnCtrlC: false`), and SIGINT/SIGTERM are handled only in `'ink'` mode. Both call `onAbort`, which sets exit `130` and closes the pool. `execute()` then returns before the summary and `logs.write()`, so the previous run's logs stay. Never `process.exit` there: it leaves raw mode on.

To add a tool: create `src/modules/<tool>/{*ConfigHandler.ts,*Executor.ts,types.ts}`, add the handler to `getHandlersBySequence()` in `src/modules/index.ts`, add the tool to `TToolName` in `runner/types.ts`, to `TOOL_NAMES`, `TOOL_SKIP_OPTIONS` and the factory map behind `createExecutor` in `runner/toolRegistry.ts` (with its `--skip-<tool>` option in `withCommonOptions`, `src/index.ts`), and its DAG edges to `buildToolDag` in `runner/dagScheduler.ts`. A tool gated on a config block also needs its `TOOL_MODULE_KEYS` entry. If `--json` output is needed, push the flag inside `prepare()`. A periodic tool extends `AbstractPeriodicExecutor`, adds a `PERIODIC_TOOL_PACKAGES` entry (which also makes it a `TPeriodicToolName`) and gets a periodic factory row.

`formatCode()` in `src/helpers/formatCode.ts` renders CJS or ESM file bodies for a given `EConfigType`; it detects nothing itself. The format is resolved once in `BasicConfigHandler.getModulesFromConfig()`: the consumer's `qoq.config.js` `configType` wins if set, otherwise the consumer's `package.json` `"type"` field (`module` → ESM, else CJS).

## Usage stats

`src/helpers/stats.ts` — consent and persistence. Transport is
`@ladamczyk/qoq-utils`' `sendStats(tool, options)`: the POST to `STATS_URL`, the
GET on `PIXEL_URL` when it doesn't land (one `options` per flag), one shared 2s
`AbortSignal.timeout` and the swallowed failures all live there and are tested
there, shared with structurelint, skillslint and the profiler. This module binds
the `'qoq'` name and re-reads both URL constants for the prompt, so the
disclosure can't name an endpoint the code doesn't use. `qoq.config.js`'s `stats: boolean` is the consent
record; `undefined` means "not asked yet".

- Asked last in the wizard (`initConfig`, after every handler's `getPrompts()`) and,
  for existing configs, in `getConfig()` — gated on `!skipInit` (so never under
  `--warmup`, `staged` or CI) **and** `process.stdout.isTTY` (so never when piped).
- `writeStatsConsent()` splices `stats: <bool>,` into the user's config source
  rather than re-serializing it, so comments/imports survive; a config whose export
  isn't an inline object literal gets a warning instead of a mangled file.
- The payload is `{ tool: 'qoq', options }`, where `options` is `getUsedOptions()` —
  argv flags that carry no value. That filter _is_ the privacy boundary: an option
  name is the whole payload, so no path, filename or config value can leak.
- Sent from `execute()` (skipped on `--warmup`) and at the end of `initConfig()`.

## Skill hint

`src/helpers/skillHint.ts` prints the `qoq` skill pitch at the end of `initConfig()`, `execute()` and `scan()`. `suggestSkill()` adds a finding-specific step. `EslintExecutor` calls it when a result has non-fixable problems, and `StylelintExecutor` when a warning has no `fix` from `computeEditInfo` (both → `fix`). `OutdatedExecutor` calls it on outdated or deprecated flags (→ `bump`), and `ScanExecutor` on any advisory (→ `bump`). `execute()` calls it itself for Knip, Structurelint or Justify-disable runs with findings (→ `fix`) and JSCPD with findings (→ `refactor`). It is skipped for `staged` (any `files`), in the silent run mode (`--json`, `--silent` or `--warmup`), when output is not a TTY, under `CLAUDECODE`, with `hints: false`, and when the skill is already in `./.claude/skills/qoq`, `~/.claude/skills/qoq` or the `qoq-agent-skills` marketplace. In a plain run it prints after the run footer. Keep the copy framed as a guarded delivery loop, not as a list of commands or a lint helper.

## Cache behavior

All tools except periodic tools and `format` use `--cache` by default; Prettier is fast enough to re-check every target, and a per-file cache made staged-vs-full runs report stale results. Cache files land in `bin/.<toolname>cache`. `--warmup` clears existing caches before pre-generating config files.

Run logs land in `bin/logs/`, written by the log store in `runner/logStore.ts`. Its `write()` deletes only the `<tool>.log` names it writes, never the rest of the directory, because through `npx` the directory can be the consumer's own `bin/logs`.

## JSON reporting (`--json`)

Each tool writes its output to `.qoq/reports/` (or `--output <path>`); `src/index.ts` creates the directory before tools run. A `--json` run prints nothing except one `<Name> crashed: <reason>` line on stderr per crashed tool: the silent reporter (`createSilentReporter` in `runner/plainReporter.ts`) drops every tool's captured output. Under `--json` every tool also produces its readable output, which goes to `bin/logs/<tool>.log` and not the terminal; `qoq logs <tool>` prints it back.
