import { existsSync, rmSync, writeFileSync } from 'fs';

import { EExitCode, executeCommand, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';
import { cosmiconfig } from 'cosmiconfig';
import c from 'picocolors';
import prompts from 'prompts';

import { formatCode } from '../helpers/formatCode.ts';
import { installPackages } from '../helpers/packages.ts';
import { printSkillHint, shouldShowSkillHint, suggestSkill } from '../helpers/skillHint.ts';
import { askStatsConsent, getUsedOptions, sendStats, writeStatsConsent } from '../helpers/stats.ts';
import { QoqConfig } from '../helpers/types.ts';

import { AbstractConfigHandler } from './abstract/AbstractConfigHandler.ts';
import { BasicConfigHandler } from './basic/BasicConfigHandler.ts';
import { BasicExecutor } from './basic/BasicExecutor.ts';
import { CheckEngineExecutor } from './check-engine/CheckEngineExecutor.ts';
import { CheckTargetExecutor } from './check-target/CheckTargetExecutor.ts';
import { EslintConfigHandler } from './eslint/EslintConfigHandler.ts';
import { EslintExecutor } from './eslint/EslintExecutor.ts';
import { JscpdConfigHandler } from './jscpd/JscpdConfigHandler.ts';
import { JscpdExecutor } from './jscpd/JscpdExecutor.ts';
import { JustifyDisableConfigHandler } from './justify-disable/JustifyDisableConfigHandler.ts';
import { JustifyDisableExecutor } from './justify-disable/JustifyDisableExecutor.ts';
import { KnipConfigHandler } from './knip/KnipConfigHandler.ts';
import { KnipExecutor } from './knip/KnipExecutor.ts';
import { OutdatedExecutor } from './outdated/OutdatedExecutor.ts';
import { PeriodicConfigHandler } from './periodic/PeriodicConfigHandler.ts';
import { PERIODIC_TOOL_PACKAGES } from './periodic/types.ts';
import { PrettierConfigHandler } from './prettier/PrettierConfigHandler.ts';
import { PrettierExecutor } from './prettier/PrettierExecutor.ts';
import { formatRunFooter, formatRunSummary, getRunExitCode } from './runner/summary.ts';
import { selectTool, TOOL_NAMES } from './runner/toolRegistry.ts';
import { ScanExecutor } from './scan/ScanExecutor.ts';
import { SkillslintConfigHandler } from './skillslint/SkillslintConfigHandler.ts';
import { SkillslintExecutor } from './skillslint/SkillslintExecutor.ts';
import { StructurelintConfigHandler } from './structurelint/StructurelintConfigHandler.ts';
import { StructurelintExecutor } from './structurelint/StructurelintExecutor.ts';
import { StylelintConfigHandler } from './stylelint/StylelintConfigHandler.ts';
import { StylelintExecutor } from './stylelint/StylelintExecutor.ts';
import { IExecutorOptions, IModulesConfig } from './types.ts';

import type { IRunSummaryEntry } from './runner/summary.ts';
import type { IToolOutcome, TToolName } from './runner/types.ts';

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
  new PrettierConfigHandler(modulesConfig, config),
  new EslintConfigHandler(modulesConfig, config),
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

export const initConfig = async (
  workspaces: IModulesConfig['workspaces'],
  skipWarmup: boolean = false
): Promise<IModulesConfig> => {
  const modulesConfig = { modules: {}, workspaces } as IModulesConfig;
  const config = {} as QoqConfig;
  const handlers = getHandlersBySequence(modulesConfig, config);

  for (const handler of handlers) {
    await handler.getPrompts();
  }

  // Last item in the wizard: it's the only question not about a tool, and it
  // needs the user to have already committed to using QoQ before it's asked.
  modulesConfig.stats = await askStatsConsent();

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

  await installPackages(handlers.flatMap((handler) => handler.getPackages()));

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

const searchUserConfig = () =>
  cosmiconfig(moduleName, { searchStrategy: 'project', searchPlaces }).search();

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
    // @todo prompts.prompt is untyped
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    const { config } = await prompts.prompt({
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
      const hint =
        tool === 'npm'
          ? "\n`npm` was removed: run `qoq outdated`, or add 'outdated' to `periodic.tools`."
          : '';

      return `Unknown tool "${tool}". Per-run tools: ${perRunNames.join(', ')}. Periodic tools: ${periodicNames.join(', ')}.${hint}`;
    }
  }

  return undefined;
};

type TExecutorRunTool = (options: IExecutorOptions, files?: string[]) => Promise<IToolOutcome>;
interface IToolExecutor {
  getName: () => string;
  runTool: TExecutorRunTool;
}

type TExecutorFactory = (
  modulesConfig: IModulesConfig,
  hide: boolean,
  named: boolean
) => IToolExecutor;

const perRun =
  (
    executorClass: new (modulesConfig: IModulesConfig, hide: boolean) => IToolExecutor
  ): TExecutorFactory =>
  (modulesConfig, hide) =>
    new executorClass(modulesConfig, hide);

// A named periodic tool also ignores its lock, so its executor gets `named` as the fourth argument.
const periodic =
  (
    executorClass: new (
      modulesConfig: IModulesConfig,
      hide: boolean,
      hideTimer: boolean,
      ignoreLock: boolean
    ) => IToolExecutor
  ): TExecutorFactory =>
  (modulesConfig, hide, named) =>
    new executorClass(modulesConfig, hide, false, named);

const EXECUTOR_FACTORIES: Record<TToolName, TExecutorFactory> = {
  knip: perRun(KnipExecutor),
  prettier: perRun(PrettierExecutor),
  jscpd: perRun(JscpdExecutor),
  eslint: perRun(EslintExecutor),
  stylelint: perRun(StylelintExecutor),
  structurelint: perRun(StructurelintExecutor),
  skillslint: perRun(SkillslintExecutor),
  'justify-disable': perRun(JustifyDisableExecutor),
  outdated: periodic(OutdatedExecutor),
  'check-engine': periodic(CheckEngineExecutor),
  'check-target': periodic(CheckTargetExecutor),
};

// ESLint, Stylelint, outdated and scan suggest from inside their executors, where the cause is known;
// those arrive on the outcome, and the rest are inferred from which tool found something.
const suggestFromEntries = (entries: IRunSummaryEntry[]): void => {
  entries.forEach(({ outcome }) => outcome.suggestedSkills.forEach((skill) => suggestSkill(skill)));

  const found = entries
    .filter(({ outcome }) => outcome.status === 'findings')
    .map(({ name }) => name);

  if (found.some((name) => ['Knip', 'Structurelint', 'Justify-disable'].includes(name))) {
    suggestSkill('fix');
  }

  if (found.includes('JSCPD')) {
    suggestSkill('refactor');
  }
};

export const execute = async (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): Promise<void> => {
  const hideMessages = !!options.silent || !!options.warmup;
  const startTime = performance.now();

  // --warmup is the IDE/postinstall shortcut, not a user-driven run.
  if (modulesConfig.stats && !options.warmup) {
    void sendStats(getUsedOptions());
  }

  const periodicError = files ? undefined : findPeriodicRunError(modulesConfig, tools);

  if (periodicError) {
    process.stderr.write(c.red(`${periodicError}\n`));
    process.exitCode = EExitCode.EXCEPTION;

    return;
  }

  const entries: IRunSummaryEntry[] = [];

  for (const tool of TOOL_NAMES) {
    const selection = selectTool(tool, modulesConfig, options, files, tools);

    if (selection === 'no row') {
      continue;
    }

    const executor = EXECUTOR_FACTORIES[tool](modulesConfig, hideMessages, !!tools?.includes(tool));

    entries.push({
      name: executor.getName(),
      outcome:
        selection === 'run'
          ? await executor.runTool(options, files)
          : { status: 'skipped', reason: selection, durationMs: 0, suggestedSkills: [] },
    });
  }

  // Not a tool: the self-check runs after everything it reports on, and hands its warnings to the summary.
  const basicExecutor = new BasicExecutor(modulesConfig, hideMessages);

  await basicExecutor.runTool(options, files, {});

  const outcomes = entries.map(({ outcome }) => outcome);
  suggestFromEntries(entries);

  if (!hideMessages) {
    process.stdout.write(
      formatRunSummary({ entries, selfcheckWarnings: basicExecutor.getWarnings() })
    );

    // `staged` (files) runs as a hook, where nobody reads a pitch.
    if (!files && shouldShowSkillHint(modulesConfig.hints)) {
      printSkillHint();
    }

    process.stdout.write(formatRunFooter(performance.now() - startTime));
  }

  const code = getRunExitCode(outcomes);

  if (code !== EExitCode.OK) {
    process.exitCode = code;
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
