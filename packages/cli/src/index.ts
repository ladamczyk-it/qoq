#!/usr/bin/env node

import { mkdirSync } from 'fs';
import { relative } from 'path';

import { readPackage } from '@npmcli/package-json/lib/read-package';
import { cac } from 'cac';

import { formatExecutionTime } from './helpers/common.ts';
import { PACKAGE_JSON_PATH, QOQ_DIR } from './helpers/constants.ts';
import { toPosix } from './helpers/paths.ts';
import {
  getConfig,
  initConfig,
  initFromAnswers,
  execute,
  loadUserConfig,
  scan,
} from './modules/index.ts';
import { parseConcurrencyOption } from './modules/runner/concurrency.ts';
import { readLastRun, readToolLog } from './modules/runner/logStore.ts';
import { TOOL_NAMES } from './modules/runner/toolRegistry.ts';
import { IExecuteOptions, IExecuteStagedOptions, TConcurrencyOption } from './modules/types.ts';

import type { ILastRunLogEntry } from './modules/runner/logStore.ts';
import type { Command } from 'cac';

export const cli = cac('qoq');

// CI runners set CI=true by convention; it only skips the setup wizard and tells
// the tools they run in CI. Output stays on unless --silent is passed.
const isCi = (): boolean => process.env.CI === 'true';

// The default and `staged` commands accept the same cache + per-tool skip flags;
// register them once so a newly added tool's --skip-<tool> can't drift between them.
const withCommonOptions = (command: Command): Command =>
  command
    .option('--disable-cache', 'Bypass per-tool caches and force a full re-run')
    .option('--config-hints', 'Print Knip config suggestions alongside check results')
    .option('--concurrency <type>', 'Run tools in parallel. [auto | off | <n>]', {
      default: 'auto',
    })
    .option('--skip-outdated', 'Skip the outdated periodic tool')
    .option('--skip-check-engine', 'Skip the check-engine periodic tool')
    .option('--skip-check-target', 'Skip the check-target periodic tool')
    // Declared only so cac accepts the removed flag; the actions refuse it.
    .option('--skip-npm', 'Removed: use --skip-outdated')
    .option('--skip-format', 'Skip formatting checks')
    .option('--skip-prettier', 'Removed: use --skip-format')
    .option('--skip-jscpd', 'Skip JSCPD copy-paste detection')
    .option('--skip-knip', 'Skip Knip unused-exports/dead-code checks')
    .option('--skip-lint', 'Skip linting')
    .option('--skip-eslint', 'Removed: use --skip-lint')
    .option('--skip-stylelint', 'Skip Stylelint CSS/SCSS linting')
    .option('--skip-structurelint', 'Skip Structurelint file/folder structure linting')
    .option('--skip-skillslint', 'Skip Skillslint skill-doc linting')
    .option('--skip-justify-disable', 'Skip Justify-disable lint-disable justification check')
    .option('--silent', 'Suppress all QoQ console output')
    .option('--json', "Write each tool's output to a JSON file in --output")
    .option('--output <path>', 'Directory for JSON reports (requires --json)', {
      default: `${QOQ_DIR}/reports`,
    });

const parseConcurrencyOrFail = (raw: unknown): TConcurrencyOption | undefined => {
  try {
    return parseConcurrencyOption(raw);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exitCode = 2;

    return undefined;
  }
};

type TWizardFlags = { dryRun?: boolean | undefined; answers?: string | undefined };

type TRemovedFlags = { skipNpm?: boolean; skipPrettier?: boolean; skipEslint?: boolean };

const refuseRemovedFlags = (options: TRemovedFlags): boolean => {
  let message: string | undefined;

  if (options.skipNpm) {
    message = '`--skip-npm` was removed: use `--skip-outdated`.';
  } else if (options.skipPrettier) {
    message = '`--skip-prettier` was removed: use `--skip-format`.';
  } else if (options.skipEslint) {
    message = '`--skip-eslint` was removed: use `--skip-lint`.';
  }

  if (!message) {
    return false;
  }

  process.stderr.write(`${message}\n`);
  process.exitCode = 2;

  return true;
};

// cac 7.1.0 lists boolean flags for mri under their camelCase name while mri
// sees `--skip-knip`, so the flag swallows the next positional as its value —
// the first file lint-staged appends. Handing mri the camelCase spelling fixes it.
// A `--no-` flag keeps its spelling: mri negates on that literal prefix and never
// reads a value for it, so it swallows nothing.
export const camelFlags = (argv: string[]): string[] =>
  argv.map((arg) =>
    arg.replace(
      /^--(?!no-)([a-z]+(?:-[a-z]+)+)$/,
      (_, name: string) =>
        `--${name.replace(/-([a-z])/g, (__, char: string) => char.toUpperCase())}`
    )
  );

withCommonOptions(
  cli
    .command('[...tools]', 'Run quality checks (optionally filtered to named tools)')
    .option('--init', 'Scaffold a qoq.config.js in the current project')
    .option('--dry-run', 'With --init: print the questions and the result as JSON, write nothing')
    .option('--answers <file>', 'With --init: answer the wizard from a JSON file, no prompts')
    .option('--check', 'Run all enabled tools and report issues (exit 1 on findings)')
    .option('--fix', 'Re-run tools in fix mode to auto-correct issues where supported')
)
  .option('--warmup', 'Pre-generate tool configs in bin/ without running any checks')
  .option('--production', 'Run tools in production mode (excludes dev-only rules)')

  .action(async (tools: string[], options: IExecuteOptions & TRemovedFlags & TWizardFlags) => {
    if (refuseRemovedFlags(options)) {
      return;
    }

    const { workspaces } = (await readPackage(PACKAGE_JSON_PATH)) as { workspaces?: string[] };
    const { init, fix, disableCache, json, output, dryRun, answers } = options;
    const concurrency = parseConcurrencyOrFail(options.concurrency);

    if (concurrency === undefined) {
      return;
    }

    if (json) {
      mkdirSync(output, { recursive: true });
    }

    if (init && (dryRun || answers)) {
      return await initFromAnswers(workspaces, { dryRun, answers });
    }

    if (init) {
      return await initConfig(workspaces);
    }

    // --warmup (IDE) and CI are non-interactive: never fall into the setup wizard.
    const config = await getConfig(workspaces, !!options.warmup || isCi());

    return await execute(
      config,
      {
        ...options,
        fix: !!fix,
        disableCache: !!disableCache,
        concurrency,
        silent: !!options.silent,
        ci: isCi(),
      },
      undefined,
      tools.length ? tools : undefined
    );
  });

withCommonOptions(
  cli.command(
    'staged [...files]',
    'Run quality checks on a specific file list (e.g. for use with lint-staged)'
  )
)
  // @todo cac hands the action its positionals before the options object
  // eslint-disable-next-line @typescript-eslint/default-param-last
  .action(async (files: string[] = [], options: IExecuteStagedOptions & TRemovedFlags) => {
    if (refuseRemovedFlags(options)) {
      return;
    }

    // Nothing to check is not a failure: say so and exit 0 rather than
    // silently widening the run to the whole repo.
    if (files.length === 0) {
      process.stdout.write(
        'No files given, nothing to check. Pass the file list, e.g. via lint-staged.\n'
      );

      return;
    }

    // lint-staged hands over absolute paths; every tool matches its globs
    // against cwd-relative ones.
    const targets = files.map((file) => toPosix(relative(process.cwd(), file)));

    const { workspaces } = (await readPackage(PACKAGE_JSON_PATH)) as { workspaces?: string[] };
    const { disableCache, json, output } = options;
    const concurrency = parseConcurrencyOrFail(options.concurrency);

    if (concurrency === undefined) {
      return;
    }

    if (json) {
      mkdirSync(output, { recursive: true });
    }

    const config = await getConfig(workspaces, true);

    return await execute(
      config,
      {
        ...options,
        fix: false,
        disableCache: !!disableCache,
        concurrency,
        silent: !!options.silent,
        ci: isCi(),
      },
      targets
    );
  });

cli
  .command('scan', 'Scan dependencies for known vulnerabilities (OSV.dev by default)')
  .option('--json', 'Write the scan report to a JSON file in --output')
  .option('--output <path>', 'Directory for JSON reports (requires --json)', {
    default: `${QOQ_DIR}/reports`,
  })
  .option('--timeout <ms>', 'Abort the scan after this many milliseconds')
  .option('--production', 'Scan production dependencies only')
  .option('--graph', 'Print the dependency paths from each finding up to your package.json files')
  .option('--silent', 'Suppress all QoQ console output')
  .action(async (options: IExecuteStagedOptions & { timeout?: number | string }) => {
    const config = await getConfig(undefined, true);

    if (options.json) {
      mkdirSync(options.output, { recursive: true });
    }

    return await scan(
      config,
      { ...options, fix: false, disableCache: false, concurrency: 'off', silent: !!options.silent },
      options.timeout === undefined ? undefined : Number(options.timeout)
    );
  });

cli
  .command('config', 'Print qoq.config as resolved, as JSON (read by the qoq skill)')
  .option('--json', 'JSON output, the only format')
  .action(async () => {
    process.stdout.write(`${JSON.stringify(await loadUserConfig())}\n`);
  });

const formatLogRow = (entry: ILastRunLogEntry): string => {
  const detail = [entry.status, entry.metric ?? entry.reason].filter(Boolean).join(' ');

  return `${entry.displayName} — ${detail} (${formatExecutionTime(entry.durationMs)})\n`;
};

cli
  .command('logs [tool]', "Print a tool's output from the last run, or list the logs")
  .action((tool?: string) => {
    if (tool === undefined) {
      const lastRun = readLastRun();

      if (lastRun === null) {
        process.stdout.write('No logs found. Run qoq first.\n');

        return;
      }
      const toolLines = lastRun.tools.filter((entry) => entry.hasLog).map(formatLogRow);

      process.stdout.write(
        [
          `Last run: ${lastRun.timestamp} · ${formatExecutionTime(lastRun.wallDurationMs)} · exit code ${lastRun.exitCode}\n`,
          ...toolLines,
        ].join('')
      );

      return;
    }
    const log = readToolLog(tool);

    if (log === null) {
      const silent = readLastRun()?.tools.find((entry) => entry.tool === tool);

      if (silent !== undefined) {
        process.stdout.write(
          `${formatLogRow(silent)}${silent.displayName} printed nothing in the last run.\n`
        );

        return;
      }
      process.stderr.write(`No log for "${tool}". Known tools: ${TOOL_NAMES.join(', ')}.\n`);
      process.exitCode = 1;

      return;
    }
    process.stdout.write(log);
  });

cli.help();

// Skip auto-parsing when imported under Vitest so the command wiring can be
// exercised in isolation; the published bin still parses on startup.
if (!process.env.VITEST) {
  cli.parse(camelFlags(process.argv));
}
