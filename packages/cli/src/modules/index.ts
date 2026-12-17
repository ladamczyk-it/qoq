import { existsSync, rmSync, writeFileSync } from 'fs';

import { EExitCode, executeCommand, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';
import { cosmiconfig } from 'cosmiconfig';
import c from 'picocolors';
import prompts from 'prompts';

import { formatExecutionTime } from '../helpers/common.ts';
import { TerminateExecutorGracefully } from '../helpers/exceptions/TerminateExecutorGracefully.ts';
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
import { ScanExecutor } from './scan/ScanExecutor.ts';
import { SkillslintConfigHandler } from './skillslint/SkillslintConfigHandler.ts';
import { SkillslintExecutor } from './skillslint/SkillslintExecutor.ts';
import { StructurelintConfigHandler } from './structurelint/StructurelintConfigHandler.ts';
import { StructurelintExecutor } from './structurelint/StructurelintExecutor.ts';
import { StylelintConfigHandler } from './stylelint/StylelintConfigHandler.ts';
import { StylelintExecutor } from './stylelint/StylelintExecutor.ts';
import { IExecutorOptions, IModulesConfig } from './types.ts';

// Only the public half of AbstractExecutor, so one array can hold executors whose
// prepare()/execute() contexts are all different types.
interface IExecutorEntry {
  name: string;
  executor: {
    getName: () => string;
    run: (options: IExecutorOptions, files?: string[]) => Promise<EExitCode>;
  };
  skip?: boolean | undefined;
  moduleKey?: keyof IModulesConfig['modules'];
  periodic?: boolean;
}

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

// A periodic row follows its config (or the named tools) and never runs on `staged`;
// a per-run row keeps the tools filter and its optional config block.
const shouldRunRow = (
  { name, skip, moduleKey, periodic }: IExecutorEntry,
  modulesConfig: IModulesConfig,
  files?: string[],
  tools?: string[]
): boolean => {
  if (skip) {
    return false;
  }

  if (periodic) {
    const enabled = modulesConfig.modules.periodic?.tools ?? [];

    return !files && (tools ? tools.includes(name) : enabled.includes(name));
  }

  return (!tools || tools.includes(name)) && !(moduleKey && !modulesConfig.modules[moduleKey]);
};

const failRun = (message: string): never => {
  process.stderr.write(c.red(`${message}\n`));
  process.exit(EExitCode.EXCEPTION);

  throw new TerminateExecutorGracefully();
};

// `staged` never gets here: a hook must not fail on a config problem a full run reports.
const validatePeriodicRun = (
  modulesConfig: IModulesConfig,
  registry: IExecutorEntry[],
  tools?: string[]
): void => {
  const periodicNames = Object.keys(PERIODIC_TOOL_PACKAGES);
  const { every, tools: periodicTools } = modulesConfig.modules.periodic ?? {
    every: PeriodicConfigHandler.DEFAULT_PERIOD_IN_DAYS,
    tools: [],
  };

  if (!Number.isInteger(every) || every < 0) {
    failRun(
      `Invalid \`periodic.every\`: ${JSON.stringify(every)}. Expected a whole number of days, 0 or more.`
    );
  }

  if (!Array.isArray(periodicTools)) {
    failRun('Invalid `periodic.tools`: expected an array of tool names.');
  }

  for (const tool of periodicTools) {
    if (!periodicNames.includes(tool)) {
      failRun(
        `Invalid \`periodic.tools\` entry "${tool}". Allowed values: ${periodicNames.join(', ')}.`
      );
    }
  }

  const perRunNames = registry.filter(({ periodic }) => !periodic).map(({ name }) => name);

  for (const tool of tools ?? []) {
    if (!perRunNames.includes(tool) && !periodicNames.includes(tool)) {
      const hint =
        tool === 'npm'
          ? "\n`npm` was removed: run `qoq outdated`, or add 'outdated' to `periodic.tools`."
          : '';

      failRun(
        `Unknown tool "${tool}". Per-run tools: ${perRunNames.join(', ')}. Periodic tools: ${periodicNames.join(', ')}.${hint}`
      );
    }
  }
};

export const execute = async (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): Promise<void> => {
  const {
    silent,
    warmup,
    skipOutdated,
    skipCheckEngine,
    skipCheckTarget,
    skipPrettier,
    skipJscpd,
    skipKnip,
    skipEslint,
    skipStylelint,
    skipStructurelint,
    skipSkillslint,
    skipJustifyDisable,
  } = options;

  const hideMessages = !!silent || !!warmup;

  const consoleTimeName = `Total execution time:`;
  const startTime = performance.now();

  // --warmup is the IDE/postinstall shortcut, not a user-driven run.
  if (modulesConfig.stats && !warmup) {
    void sendStats(getUsedOptions());
  }

  // A named tool also ignores its periodic lock, so the executor sees it as its fourth argument.
  const named = (name: string): boolean => !!tools?.includes(name);

  // One row per tool, in run order. `moduleKey` marks the tools that additionally
  // need their config block present (stylelint, structurelint, skillslint) —
  // that gate is the only real difference between the rows.
  const registry: IExecutorEntry[] = [
    { name: 'knip', executor: new KnipExecutor(modulesConfig, hideMessages), skip: skipKnip },
    {
      name: 'prettier',
      executor: new PrettierExecutor(modulesConfig, hideMessages),
      skip: skipPrettier,
    },
    { name: 'jscpd', executor: new JscpdExecutor(modulesConfig, hideMessages), skip: skipJscpd },
    { name: 'eslint', executor: new EslintExecutor(modulesConfig, hideMessages), skip: skipEslint },
    {
      name: 'stylelint',
      executor: new StylelintExecutor(modulesConfig, hideMessages),
      skip: skipStylelint,
      moduleKey: 'stylelint',
    },
    {
      name: 'structurelint',
      executor: new StructurelintExecutor(modulesConfig, hideMessages),
      skip: skipStructurelint,
      moduleKey: 'structurelint',
    },
    {
      name: 'skillslint',
      executor: new SkillslintExecutor(modulesConfig, hideMessages),
      skip: skipSkillslint,
      moduleKey: 'skillslint',
    },
    {
      name: 'justify-disable',
      executor: new JustifyDisableExecutor(modulesConfig, hideMessages),
      skip: skipJustifyDisable,
      moduleKey: 'justifyDisable',
    },
    // Last, so lint output doesn't scroll it away.
    {
      name: 'outdated',
      executor: new OutdatedExecutor(modulesConfig, hideMessages, false, named('outdated')),
      skip: skipOutdated,
      periodic: true,
    },
    {
      name: 'check-engine',
      executor: new CheckEngineExecutor(modulesConfig, hideMessages, false, named('check-engine')),
      skip: skipCheckEngine,
      periodic: true,
    },
    {
      name: 'check-target',
      executor: new CheckTargetExecutor(modulesConfig, hideMessages, false, named('check-target')),
      skip: skipCheckTarget,
      periodic: true,
    },
  ];

  if (!files) {
    validatePeriodicRun(modulesConfig, registry, tools);
  }

  const responses: Record<string, EExitCode> = {};

  for (const entry of registry) {
    if (!shouldRunRow(entry, modulesConfig, files, tools)) {
      continue;
    }

    responses[entry.executor.getName()] = await entry.executor.run(options, files);
  }

  // Not a tool: the self-check runs unconditionally, after everything it reports on.
  const basicExecutor = new BasicExecutor(modulesConfig, hideMessages);

  responses[basicExecutor.getName()] = await basicExecutor.run(options, files);

  const failed = Object.keys(responses).filter((key) => responses[key] !== EExitCode.OK);

  failed.forEach((key) => {
    process.exitCode = EExitCode.ERROR;

    process.stderr.write(c.red(`\nQoQ found some ${key} errors!\n\n`));
  });

  // ESLint, Stylelint, outdated and scan suggest from inside their executors, where the cause is known.
  if (failed.some((key) => ['Knip', 'Structurelint', 'Justify-disable'].includes(key))) {
    suggestSkill('fix');
  }

  if (failed.includes('JSCPD')) {
    suggestSkill('refactor');
  }

  // `staged` (files) runs as a hook, where nobody reads a pitch.
  if (!hideMessages && !files && shouldShowSkillHint(modulesConfig.hints)) {
    printSkillHint();
  }

  if (!hideMessages) {
    process.stdout.write('\n-------------------------\n\n');

    process.stdout.write(
      `${c.italic(c.gray(consoleTimeName))} ${formatExecutionTime(performance.now() - startTime)}\n`
    );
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
