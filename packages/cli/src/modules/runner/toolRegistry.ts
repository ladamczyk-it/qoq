import { CheckEngineExecutor } from '../check-engine/CheckEngineExecutor.ts';
import { CheckTargetExecutor } from '../check-target/CheckTargetExecutor.ts';
import { OxfmtExecutor } from '../format/OxfmtExecutor.ts';
import { PrettierExecutor } from '../format/PrettierExecutor.ts';
import { DEFAULT_FORMAT_ENGINE } from '../format/types.ts';
import { JscpdExecutor } from '../jscpd/JscpdExecutor.ts';
import { JustifyDisableExecutor } from '../justify-disable/JustifyDisableExecutor.ts';
import { KnipExecutor } from '../knip/KnipExecutor.ts';
import { EslintExecutor } from '../lint/EslintExecutor.ts';
import { OxlintExecutor } from '../lint/OxlintExecutor.ts';
import { DEFAULT_LINT_ENGINE } from '../lint/types.ts';
import { OutdatedExecutor } from '../outdated/OutdatedExecutor.ts';
import { PERIODIC_TOOL_PACKAGES } from '../periodic/types.ts';
import { SkillslintExecutor } from '../skillslint/SkillslintExecutor.ts';
import { StructurelintExecutor } from '../structurelint/StructurelintExecutor.ts';
import { StylelintExecutor } from '../stylelint/StylelintExecutor.ts';

import type { AbstractExecutor } from '../abstract/AbstractExecutor.ts';
import type { IExecuteStagedOptions, IExecutorOptions, IModulesConfig } from '../types.ts';
import type { TToolName } from './types.ts';

export const TOOL_NAMES: TToolName[] = [
  'knip',
  'format',
  'lint',
  'stylelint',
  'jscpd',
  'structurelint',
  'skillslint',
  'justify-disable',
  'outdated',
  'check-engine',
  'check-target',
];

export const TOOL_MODULE_KEYS: Partial<Record<TToolName, keyof IModulesConfig['modules']>> = {
  stylelint: 'stylelint',
  structurelint: 'structurelint',
  skillslint: 'skillslint',
  'justify-disable': 'justifyDisable',
};

export const TOOL_SKIP_OPTIONS: Record<
  TToolName,
  Extract<keyof IExecuteStagedOptions, `skip${string}`>
> = {
  knip: 'skipKnip',
  format: 'skipFormat',
  jscpd: 'skipJscpd',
  lint: 'skipLint',
  stylelint: 'skipStylelint',
  structurelint: 'skipStructurelint',
  skillslint: 'skipSkillslint',
  'justify-disable': 'skipJustifyDisable',
  outdated: 'skipOutdated',
  'check-engine': 'skipCheckEngine',
  'check-target': 'skipCheckTarget',
};

type TPreSkipReason = 'skipped by flag' | 'not selected' | 'not configured';
export type TToolSelection = 'run' | 'no row' | TPreSkipReason;

export const selectTool = (
  tool: TToolName,
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): TToolSelection => {
  if (
    tool in PERIODIC_TOOL_PACKAGES &&
    (files || !(tools ?? modulesConfig.modules.periodic?.tools ?? []).includes(tool))
  ) {
    return 'no row';
  }
  // Stylelint is for UI projects only: without a block it gets a row only when asked for by name
  if (tool === 'stylelint' && !modulesConfig.modules.stylelint && !tools?.includes(tool)) {
    return 'no row';
  }
  if (options[TOOL_SKIP_OPTIONS[tool]]) {
    return 'skipped by flag';
  }
  if (tools && !tools.includes(tool)) {
    return 'not selected';
  }

  const moduleKey = TOOL_MODULE_KEYS[tool];
  if (moduleKey && !modulesConfig.modules[moduleKey]) {
    return 'not configured';
  }

  return 'run';
};

type TExecutorOptions = { silent: boolean; ignoreLock: boolean };
type TExecutorFactory = (
  modulesConfig: IModulesConfig,
  executorOptions: TExecutorOptions
) => AbstractExecutor<unknown>;

const perRun =
  (
    executorClass: new (modulesConfig: IModulesConfig, silent: boolean) => AbstractExecutor<unknown>
  ): TExecutorFactory =>
  (modulesConfig, { silent }) =>
    new executorClass(modulesConfig, silent);

// A named periodic tool also ignores its lock, so its executor gets `ignoreLock` as the fourth argument.
const periodic =
  (
    executorClass: new (
      modulesConfig: IModulesConfig,
      silent: boolean,
      hideTimer: boolean,
      ignoreLock: boolean
    ) => AbstractExecutor<unknown>
  ): TExecutorFactory =>
  (modulesConfig, { silent, ignoreLock }) =>
    new executorClass(modulesConfig, silent, false, ignoreLock);

const format: TExecutorFactory = (modulesConfig, executorOptions) => {
  const engine = modulesConfig.modules.format?.engine ?? DEFAULT_FORMAT_ENGINE;

  return perRun(engine === 'prettier' ? PrettierExecutor : OxfmtExecutor)(
    modulesConfig,
    executorOptions
  );
};

const lint: TExecutorFactory = (modulesConfig, executorOptions) => {
  const engine = modulesConfig.modules.lint?.engine ?? DEFAULT_LINT_ENGINE;

  return perRun(engine === 'oxlint' ? OxlintExecutor : EslintExecutor)(
    modulesConfig,
    executorOptions
  );
};

const EXECUTOR_FACTORIES: Record<TToolName, TExecutorFactory> = {
  knip: perRun(KnipExecutor),
  format,
  jscpd: perRun(JscpdExecutor),
  lint,
  stylelint: perRun(StylelintExecutor),
  structurelint: perRun(StructurelintExecutor),
  skillslint: perRun(SkillslintExecutor),
  'justify-disable': perRun(JustifyDisableExecutor),
  outdated: periodic(OutdatedExecutor),
  'check-engine': periodic(CheckEngineExecutor),
  'check-target': periodic(CheckTargetExecutor),
};

export const createExecutor = (
  tool: TToolName,
  modulesConfig: IModulesConfig,
  executorOptions: TExecutorOptions
): AbstractExecutor<unknown> => EXECUTOR_FACTORIES[tool](modulesConfig, executorOptions);
