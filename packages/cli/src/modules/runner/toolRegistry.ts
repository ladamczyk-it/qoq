import { PERIODIC_TOOL_PACKAGES } from '../periodic/types.ts';

import type { IExecuteStagedOptions, IExecutorOptions, IModulesConfig } from '../types.ts';
import type { TToolName } from './types.ts';

export const TOOL_NAMES: TToolName[] = [
  'knip',
  'prettier',
  'jscpd',
  'eslint',
  'stylelint',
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
  prettier: 'skipPrettier',
  jscpd: 'skipJscpd',
  eslint: 'skipEslint',
  stylelint: 'skipStylelint',
  structurelint: 'skipStructurelint',
  skillslint: 'skipSkillslint',
  'justify-disable': 'skipJustifyDisable',
  outdated: 'skipOutdated',
  'check-engine': 'skipCheckEngine',
  'check-target': 'skipCheckTarget',
};

export type TPreSkipReason = 'skipped by flag' | 'not selected' | 'not configured';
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
