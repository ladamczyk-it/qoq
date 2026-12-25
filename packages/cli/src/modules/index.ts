import { existsSync, readFileSync, rmSync, writeFileSync } from 'fs';

import {
  EExitCode,
  executeCommand,
  isPackageInstalled,
  resolveCwdRelativePath,
} from '@ladamczyk/qoq-utils';
import { cosmiconfig } from 'cosmiconfig';
import c from 'picocolors';

import { WizardCancelledError } from '../helpers/exceptions/WizardCancelledError.ts';
import { formatCode } from '../helpers/formatCode.ts';
import { installPackages } from '../helpers/packages.ts';
import { addQoqScripts } from '../helpers/packageScripts.ts';
import { printSkillHint, shouldShowSkillHint, suggestSkill } from '../helpers/skillHint.ts';
import { askStatsConsent, getUsedOptions, sendStats, writeStatsConsent } from '../helpers/stats.ts';
import { QoqConfig } from '../helpers/types.ts';
import {
  ask,
  endWizardSession,
  findUnusedAnswers,
  getWizardSession,
  startWizardSession,
} from '../helpers/wizard.ts';

import { AbstractConfigHandler } from './abstract/AbstractConfigHandler.ts';
import { BasicConfigHandler } from './basic/BasicConfigHandler.ts';
import { BasicExecutor } from './basic/BasicExecutor.ts';
import { findFormatError, findRenamedKeyError } from './format/findFormatError.ts';
import { FormatConfigHandler } from './format/FormatConfigHandler.ts';
import { EModulesPrettier } from './format/types.ts';
import { JscpdConfigHandler } from './jscpd/JscpdConfigHandler.ts';
import { JustifyDisableConfigHandler } from './justify-disable/JustifyDisableConfigHandler.ts';
import { KnipConfigHandler } from './knip/KnipConfigHandler.ts';
import { findLintError, findRenamedLintKeyError } from './lint/findLintError.ts';
import { LintConfigHandler } from './lint/LintConfigHandler.ts';
import { PeriodicConfigHandler } from './periodic/PeriodicConfigHandler.ts';
import { PERIODIC_TOOL_PACKAGES } from './periodic/types.ts';
import { TAIL_LINES } from './runner/accordionState.ts';
import { resolvePoolSize } from './runner/concurrency.ts';
import { buildToolDag, runDag } from './runner/dagScheduler.ts';
import { createLogStore } from './runner/logStore.ts';
import { createPlainReporter, createSilentReporter } from './runner/plainReporter.ts';
import { formatLogsHint, getRunExitCode } from './runner/summary.ts';
import { createExecutor, selectTool, TOOL_NAMES } from './runner/toolRegistry.ts';
import { selectRunMode } from './runner/types.ts';
import { WorkerPool } from './runner/workerPool.ts';
import { ScanExecutor } from './scan/ScanExecutor.ts';
import { SkillslintConfigHandler } from './skillslint/SkillslintConfigHandler.ts';
import { StructurelintConfigHandler } from './structurelint/StructurelintConfigHandler.ts';
import { StylelintConfigHandler } from './stylelint/StylelintConfigHandler.ts';
import { IExecutorOptions, IModulesConfig } from './types.ts';

import type { ILastRunLogEntry, ILastRunMetadata, ILogStore } from './runner/logStore.ts';
import type { IRunSummaryEntry } from './runner/summary.ts';
import type { IRunReporter, IToolOutcome, TRunMode, TToolName } from './runner/types.ts';

const ABORT_EXIT_CODE = 130;

const moduleName = 'qoq';
const searchPlaces = [
  `${moduleName}.config.ts`,
  `${moduleName}.config.js`,
  `${moduleName}.config.cjs`,
  `${moduleName}.config.mjs`,
];

// Every handler writes into the same `modulesConfig` / `config` pair it is
// handed; the order below is the order those writes happen in, and the array is
// built once per flow so a handler's state survives across the three passes.
const getHandlersBySequence = (
  modulesConfig: IModulesConfig,
  config: QoqConfig
): AbstractConfigHandler[] => [
  new BasicConfigHandler(modulesConfig, config),
  new PeriodicConfigHandler(modulesConfig, config),
  new KnipConfigHandler(modulesConfig, config),
  new FormatConfigHandler(modulesConfig, config),
  new LintConfigHandler(modulesConfig, config),
  new JscpdConfigHandler(modulesConfig, config),
  new StylelintConfigHandler(modulesConfig, config),
  new StructurelintConfigHandler(modulesConfig, config),
  new SkillslintConfigHandler(modulesConfig, config),
  new JustifyDisableConfigHandler(modulesConfig, config),
];

const getModulesFromConfig = (
  config: QoqConfig,
  workspaces: IModulesConfig['workspaces']
): IModulesConfig => {
  const modulesConfig = { modules: {}, workspaces } as IModulesConfig;

  getHandlersBySequence(modulesConfig, config).forEach((handler) => handler.getModulesFromConfig());

  // Keep the raw user config around so the BasicExecutor health check can compare
  // it against the defaults the handlers just merged in.
  modulesConfig.rawConfig = config;

  return modulesConfig;
};

const getMissingPackages = (handlers: AbstractConfigHandler[]): string[] =>
  handlers
    .flatMap((handler) => handler.getPackages())
    .filter((dependency) => !isPackageInstalled(dependency));

export const initConfig = async (
  workspaces: IModulesConfig['workspaces'],
  skipWarmup: boolean = false
): Promise<IModulesConfig & { config?: QoqConfig; packages?: string[] }> => {
  const modulesConfig = { modules: {}, workspaces } as IModulesConfig;
  const config = {} as QoqConfig;
  const handlers = getHandlersBySequence(modulesConfig, config);

  try {
    for (const handler of handlers) {
      await handler.getPrompts();
    }
  } catch (error) {
    if (!(error instanceof WizardCancelledError)) {
      throw error;
    }

    process.stderr.write(c.red(`${error.message}\n`));
    // Both entry points leave this promise unhandled, which would print a stack trace.
    process.exit(EExitCode.EXCEPTION);
  }

  const session = getWizardSession();

  // Last item in the wizard: it's the only question not about a tool, and it
  // needs the user to have already committed to using QoQ before it's asked.
  // A session that leaves it open records no consent, so the first run asks.
  const stats = await askStatsConsent();

  if (!session || 'stats' in session.answers) {
    modulesConfig.stats = stats;
  }

  if (session?.dryRun) {
    handlers.forEach((handler) => handler.getConfigFromModules());
    modulesConfig.configPaths = getModulesFromConfig(config, workspaces).configPaths;

    return { ...modulesConfig, config, packages: getMissingPackages(handlers) };
  }

  searchPlaces.forEach((filename) => {
    const filepath = resolveCwdRelativePath(`/${filename}`);
    if (existsSync(filepath)) {
      rmSync(filepath);
    }
  });

  handlers.forEach((handler) => handler.getConfigFromModules());

  writeFileSync(
    resolveCwdRelativePath(`/${moduleName}.config.js`),
    formatCode(modulesConfig.configType, {}, [], JSON.stringify(config))
  );

  // No prompt asks for these, and the run that follows the wizard reads them.
  modulesConfig.configPaths = getModulesFromConfig(config, workspaces).configPaths;

  // A versioned spec (the oxfmt pin) never matches, so its handler decides about it.
  addQoqScripts(resolveCwdRelativePath('/package.json'));

  await installPackages(getMissingPackages(handlers));

  if (!skipWarmup) {
    await executeCommand('qoq', ['--warmup']);
  }

  if (modulesConfig.stats) {
    void sendStats(getUsedOptions());
  }

  // Explicit --init only: a wizard reached from a run would print it twice.
  if (!skipWarmup && shouldShowSkillHint()) {
    printSkillHint();
  }

  return modulesConfig;
};

// `qoq --init --dry-run` and `--answers <file>`: the wizard for a caller with no
// TTY. stdout is one JSON report, also when the wizard stops on a bad answer.
export const initFromAnswers = async (
  workspaces: IModulesConfig['workspaces'],
  {
    answers: answersPath,
    dryRun = false,
  }: { answers?: string | undefined; dryRun?: boolean | undefined }
): Promise<void> => {
  const existingConfig = (await searchUserConfig())?.filepath ?? null;
  const report = (body: Record<string, unknown>): void => {
    process.stdout.write(`${JSON.stringify({ existingConfig, ...body }, null, 2)}\n`);
  };
  const fail = (error: string, body: Record<string, unknown> = {}): void => {
    report({ error, ...body });
    process.exitCode = EExitCode.EXCEPTION;
  };

  // The wizard rebuilds the config from nothing, and a caller like this one
  // has nobody watching what that drops.
  if (existingConfig && !dryRun) {
    fail(`${existingConfig} exists: edit it in place, --answers never rewrites a config.`);

    return;
  }

  let answers: Record<string, unknown> = {};

  try {
    if (answersPath) {
      answers = JSON.parse(readFileSync(answersPath, 'utf8')) as Record<string, unknown>;
    }
  } catch (error) {
    fail(`Can't read ${answersPath}: ${(error as Error).message}`);

    return;
  }

  // A dry run goes first even when applying, so a bad answer writes nothing.
  for (const isDryRun of dryRun ? [true] : [true, false]) {
    const session = startWizardSession(answers, isDryRun);

    try {
      const { config, packages } = await initConfig(workspaces);
      const unused = findUnusedAnswers(session);

      if (unused.length > 0) {
        fail(`No question matches: ${unused.join(', ')}`, { questions: session.questions });

        return;
      }

      if (dryRun) {
        report({ questions: session.questions, config, packages, writes: session.writes });
      }
    } catch (error) {
      fail((error as Error).message, { questions: session.questions });

      return;
    } finally {
      endWizardSession();
    }
  }
};

const searchUserConfig = () =>
  cosmiconfig(moduleName, { searchStrategy: 'project', searchPlaces }).search();

// For worker threads: loads the config itself, never prompts, asks no consent and
// prints nothing, since a worker has no terminal to talk to.
export const loadModulesConfig = async (
  workspaces?: IModulesConfig['workspaces']
): Promise<IModulesConfig> =>
  getModulesFromConfig(((await searchUserConfig())?.config as QoqConfig) ?? {}, workspaces);

// `qoq config --json`: the file as the user wrote it, resolved the way every run
// resolves it, so the skill reads future flags without grepping source text.
// No wizard, no defaults merged, no stats.
export const loadUserConfig = async (): Promise<{
  filepath: string | null;
  config: QoqConfig;
}> => {
  const result = await searchUserConfig();

  return { filepath: result?.filepath ?? null, config: (result?.config as QoqConfig) ?? {} };
};

export const getConfig = async (
  workspaces: IModulesConfig['workspaces'],
  skipInit: boolean = false
): Promise<IModulesConfig> => {
  const qoqConfig = await searchUserConfig();

  if (!skipInit && !qoqConfig) {
    const { config } = await ask<{ config?: boolean }>({
      type: 'toggle',
      name: 'config',
      message: `No QoQ config found, do You want to run setup now?`,
      initial: true,
      active: c.green('yes'),
      inactive: c.red('no'),
    });

    if (!config) {
      process.stderr.write('Running with defaults\n');

      return getModulesFromConfig({}, workspaces);
    }

    return initConfig(workspaces, true);
  }

  if (!qoqConfig) {
    process.stderr.write('No QoQ config found, running with defaults\n');
  }

  // No config + skipInit (staged, --warmup, CI): run on defaults instead of
  // dereferencing an undefined config in the handler chain.
  const config = (qoqConfig?.config as QoqConfig) ?? {};

  // Ask once, only where an answer can be both given and stored: skipInit covers
  // --warmup/staged/CI, isTTY covers piped or otherwise non-interactive shells,
  // and without a config file there is nowhere to record the answer.
  if (!skipInit && qoqConfig && config.stats === undefined && process.stdout.isTTY) {
    config.stats = await askStatsConsent();

    writeStatsConsent(qoqConfig.filepath, config.stats);
  }

  return getModulesFromConfig(config, workspaces);
};

const UNKNOWN_TOOL_HINTS: Partial<Record<string, string>> = {
  npm: "\n`npm` was removed: run `qoq outdated`, or add 'outdated' to `periodic.tools`.",
  prettier: '\n`prettier` was renamed to `format`.',
  eslint: '\n`eslint` was renamed to `lint`.',
};

// `staged` never gets here: a hook must not fail on a config problem a full run reports.
const findPeriodicRunError = (
  modulesConfig: IModulesConfig,
  tools?: string[]
): string | undefined => {
  const periodicNames = Object.keys(PERIODIC_TOOL_PACKAGES);
  const { every, tools: periodicTools } = modulesConfig.modules.periodic ?? {
    every: PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS,
    tools: [],
  };

  if (!Number.isInteger(every) || every < 0) {
    return `Invalid \`periodic.every\`: ${JSON.stringify(every)}. Expected a whole number of days, 0 or more.`;
  }

  if (!Array.isArray(periodicTools)) {
    return 'Invalid `periodic.tools`: expected an array of tool names.';
  }

  for (const tool of periodicTools) {
    if (!periodicNames.includes(tool)) {
      return `Invalid \`periodic.tools\` entry "${tool}". Allowed values: ${periodicNames.join(', ')}.`;
    }
  }

  const perRunNames = TOOL_NAMES.filter((name) => !periodicNames.includes(name));

  for (const tool of tools ?? []) {
    if (!perRunNames.includes(tool as TToolName) && !periodicNames.includes(tool)) {
      const hint = UNKNOWN_TOOL_HINTS[tool] ?? '';

      return `Unknown tool "${tool}". Per-run tools: ${perRunNames.join(', ')}. Periodic tools: ${periodicNames.join(', ')}.${hint}`;
    }
  }

  return undefined;
};

const findRemovedNpmKeyError = ({ rawConfig }: IModulesConfig): string | undefined =>
  rawConfig && 'npm' in rawConfig
    ? "`npm` was removed: use `periodic: { tools: ['outdated'], every }`."
    : undefined;

const findExecuteConfigError = (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): string | undefined =>
  (files ? undefined : findPeriodicRunError(modulesConfig, tools)) ??
  findFormatError(modulesConfig, options) ??
  findLintError(modulesConfig, options) ??
  (options.warmup ? undefined : findRemovedNpmKeyError(modulesConfig));

const stopRun = (message: string): void => {
  process.stderr.write(c.red(`${message}\n`));
  process.exitCode = EExitCode.EXCEPTION;
};

// ESLint, Stylelint, outdated and scan suggest from inside their executors, where the cause is known;
// those arrive on the outcome, and the rest are inferred from which tool found something.
const suggestFromEntries = (
  entries: IRunSummaryEntry[],
  outcomes: Partial<Record<TToolName, IToolOutcome>>
): void => {
  entries.forEach(({ outcome }) => outcome.suggestedSkills.forEach((skill) => suggestSkill(skill)));

  const found = TOOL_NAMES.filter((tool) => outcomes[tool]?.status === 'findings');

  if (found.some((tool) => ['knip', 'structurelint', 'justify-disable'].includes(tool))) {
    suggestSkill('fix');
  }

  if (found.includes('jscpd')) {
    suggestSkill('refactor');
  }
};

// Tools run in workers; the executors built here only tell the reporters their display names.
const getToolDisplayNames = (modulesConfig: IModulesConfig): Record<TToolName, string> =>
  Object.fromEntries(
    TOOL_NAMES.map((tool) => [
      tool,
      createExecutor(tool, modulesConfig, { silent: true, ignoreLock: false }).getName(),
    ])
  ) as Record<TToolName, string>;

interface IAbortState {
  isAborted: boolean;
  pool?: WorkerPool;
  reporter?: { unmount(): void };
}

interface IInkSession {
  reporter: IRunReporter & { unmount(): void };
  abort: IAbortState;
  release: () => void;
}

// Ink is imported only here, so a run that never mounts it never loads ink or react.
const mountInk = async (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  names: Record<TToolName, string>,
  files?: string[],
  tools?: string[]
): Promise<IInkSession> => {
  const abort: IAbortState = { isAborted: false };

  // Never process.exit here: it would leave raw mode on. Closing the pool crashes the pending
  // jobs, which lets runDag finish and execute() return on its own.
  const onAbort = (): void => {
    if (abort.isAborted) {
      return;
    }

    abort.isAborted = true;
    process.exitCode = ABORT_EXIT_CODE;
    abort.reporter?.unmount();
    void abort.pool?.close();
  };

  const { createInkReporter } = await import('./runner/inkReporter.ts');
  const reporter = await createInkReporter({
    tools: TOOL_NAMES.filter(
      (tool) => selectTool(tool, modulesConfig, options, files, tools) !== 'no row'
    ),
    names,
    stdout: process.stdout,
    stdin: process.stdin,
    onAbort,
  });

  abort.reporter = reporter;
  process.once('SIGINT', onAbort);
  process.once('SIGTERM', onAbort);

  if (abort.isAborted) {
    reporter.unmount();
  }

  return {
    reporter,
    abort,
    release: () => {
      process.off('SIGINT', onAbort);
      process.off('SIGTERM', onAbort);
      reporter.unmount();
    },
  };
};

const runToolsInPool = async (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  reporter: IRunReporter,
  logs?: ILogStore,
  files?: string[],
  tools?: string[],
  abort?: IAbortState
): Promise<Partial<Record<TToolName, IToolOutcome>>> => {
  const preSkipped: Partial<Record<TToolName, string>> = {};
  const nodes = buildToolDag(options).filter(({ tool }) => {
    const selection = selectTool(tool, modulesConfig, options, files, tools);

    if (selection !== 'run' && selection !== 'no row') {
      preSkipped[tool] = selection;
    }

    return selection !== 'no row';
  });
  const poolSize = resolvePoolSize(options.concurrency);
  const { workspaces } = modulesConfig;
  const pool = new WorkerPool({ size: poolSize, ...(workspaces && { workspaces }) });

  try {
    if (abort) {
      abort.pool = pool;
    }

    // Aborted before the pool existed: a closed pool crashes every job, so no tool starts.
    if (abort?.isAborted) {
      await pool.close();
    }

    return await runDag({
      nodes,
      preSkipped,
      poolSize,
      runner: pool.run,
      request: { options, ...(files && { files }), ...(tools && { namedTools: tools }) },
      events: {
        onStart: (tool) => reporter.onToolStart(tool),
        onOutput: (tool, stream, chunk) => {
          logs?.record(tool, chunk);
          reporter.onToolOutput(tool, stream, chunk);
        },
        onProgress: (tool, detail) => reporter.onToolProgress(tool, detail),
        onFinish: (tool, outcome) => reporter.onToolFinish(tool, outcome),
      },
    });
  } finally {
    await pool.close();
  }
};

// The message of the failure, so a read-only or full disk costs the user the logs and not the summary.
const saveLogs = (logs: ILogStore, metadata: ILastRunMetadata): string | undefined => {
  try {
    logs.write(metadata);

    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

const printLogsNotice = (hasLogs: boolean, logsError: string | undefined, mode: TRunMode) => {
  if (mode === 'silent') {
    return;
  }

  if (logsError !== undefined) {
    process.stderr.write(`Could not save the run logs: ${logsError}\n`);
  } else if (hasLogs) {
    process.stdout.write(formatLogsHint(mode === 'ink' ? TAIL_LINES : undefined));
  }
};

// On the main thread: the plain reporter shows a tool's output only when it fails.
const printFormatDeprecation = (
  modulesConfig: IModulesConfig,
  isSilent: boolean,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): void => {
  const { configPaths, modules } = modulesConfig;

  if (
    isSilent ||
    modules.format?.engine !== 'prettier' ||
    selectTool('format', modulesConfig, options, files, tools) !== 'run'
  ) {
    return;
  }

  const configPath = resolveCwdRelativePath(configPaths.format);

  if (
    existsSync(configPath) &&
    readFileSync(configPath, 'utf-8').includes(EModulesPrettier.PRETTIER_WITH_JSON_SORT)
  ) {
    process.stderr.write(
      c.yellow(
        '`@ladamczyk/qoq-prettier-with-json-sort` is deprecated: use `@ladamczyk/qoq-prettier`.\n'
      )
    );
  }
};

export const execute = async (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): Promise<void> => {
  const startTime = performance.now();

  // --warmup is the IDE/postinstall shortcut, not a user-driven run.
  if (modulesConfig.stats && !options.warmup) {
    void sendStats(getUsedOptions());
  }

  const configError = findExecuteConfigError(modulesConfig, options, files, tools);

  if (configError) {
    stopRun(configError);

    return;
  }

  const names = getToolDisplayNames(modulesConfig);
  const mode = selectRunMode(options, files, !!process.stdout.isTTY && !!process.stdin.isTTY);
  const isSilent = mode === 'silent';
  const inkSession =
    mode === 'ink' ? await mountInk(modulesConfig, options, names, files, tools) : undefined;
  const reporter =
    inkSession?.reporter ??
    (isSilent
      ? createSilentReporter((text) => process.stderr.write(text), names)
      : createPlainReporter((text) => process.stdout.write(text), names));
  const isAborted = (): boolean => !!inkSession?.abort.isAborted;

  try {
    // --warmup is not a run anyone reads, and must leave the previous run's logs alone.
    const logs = options.warmup ? undefined : createLogStore();
    const outcomes = await runToolsInPool(
      modulesConfig,
      options,
      reporter,
      logs,
      files,
      tools,
      inkSession?.abort
    );

    if (isAborted()) {
      return;
    }

    const entries = TOOL_NAMES.flatMap((tool): IRunSummaryEntry[] => {
      const outcome = outcomes[tool];

      return outcome ? [{ name: names[tool], outcome }] : [];
    });

    // Not a tool: the self-check runs after everything it reports on, and hands its warnings to the summary.
    const basicExecutor = new BasicExecutor(modulesConfig, isSilent);

    const selfcheckOutcome = await basicExecutor.runTool(options, files, {});

    if (isAborted()) {
      return;
    }

    // Only a crash is reported: its warnings never fail a run.
    if (selfcheckOutcome.status === 'crashed') {
      entries.push({ name: 'Selfcheck', outcome: selfcheckOutcome });
    }

    suggestFromEntries(entries, outcomes);

    const wallDurationMs = performance.now() - startTime;
    const code = getRunExitCode(entries.map(({ outcome }) => outcome));

    // Before the reporter, so a crash while rendering still leaves the logs.
    // A failed write must not cost the user the summary.
    const logsError = logs
      ? saveLogs(logs, {
          timestamp: new Date().toISOString(),
          exitCode: code,
          wallDurationMs,
          sumToolDurationMs: entries.reduce((sum, { outcome }) => sum + outcome.durationMs, 0),
          tools: TOOL_NAMES.flatMap((tool): ILastRunLogEntry[] => {
            const outcome = outcomes[tool];

            return outcome
              ? [
                  {
                    tool,
                    displayName: names[tool],
                    status: outcome.status,
                    durationMs: outcome.durationMs,
                    ...(outcome.metric !== undefined && { metric: outcome.metric }),
                    ...(outcome.reason !== undefined && { reason: outcome.reason }),
                    hasLog: logs.hasLog(tool),
                  },
                ]
              : [];
          }),
        })
      : undefined;

    await reporter.finish(
      { entries, selfcheckWarnings: basicExecutor.getWarnings() },
      wallDurationMs
    );

    // `staged` (files) runs as a hook, where nobody reads a pitch.
    if (!isSilent && !files && shouldShowSkillHint(modulesConfig.hints)) {
      printSkillHint();
    }

    printLogsNotice(!!logs, logsError, mode);

    printFormatDeprecation(modulesConfig, isSilent, options, files, tools);

    if (code !== EExitCode.OK) {
      process.exitCode = code;
    }
  } finally {
    inkSession?.release();
  }
};

// scan is not a registry row on purpose; it may become an opt-in flag on `--check`
// for pre-push use once real-world scan timing is validated.
export const scan = async (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  timeout?: number
): Promise<void> => {
  if (modulesConfig.stats && !options.warmup) {
    void sendStats(getUsedOptions());
  }

  const renamedKeyError =
    findRenamedKeyError(modulesConfig) ??
    findRenamedLintKeyError(modulesConfig) ??
    findRemovedNpmKeyError(modulesConfig);

  if (renamedKeyError) {
    stopRun(renamedKeyError);

    return;
  }

  const result = await new ScanExecutor(modulesConfig, !!options.silent, false, timeout).run(
    options
  );

  if (result !== EExitCode.OK) {
    process.exitCode = EExitCode.ERROR;
  }

  if (!options.silent && shouldShowSkillHint(modulesConfig.hints)) {
    printSkillHint();
  }
};
