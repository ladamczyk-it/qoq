import { EConfigType, QoqConfig } from '../helpers/types.ts';

import { IModuleEslintConfig } from './eslint/types.ts';
import { IModuleJscpdConfig } from './jscpd/types.ts';
import { IModuleJustifyDisableConfig } from './justify-disable/types.ts';
import { IModuleKnipConfig } from './knip/types.ts';
import { IModulePrettierConfig } from './prettier/types.ts';
import { IModuleSkillslintConfig } from './skillslint/types.ts';
import { TModuleStructurelintConfig } from './structurelint/types.ts';
import { TModuleStylelintConfig } from './stylelint/types.ts';

export interface IModulesConfig {
  srcPath: string;
  configType: EConfigType;
  configPaths: {
    prettier: string;
    eslint: string;
    stylelint: string;
  };
  workspaces?: string[];
  stats?: boolean;
  hints?: boolean;
  // Raw, user-authored qoq.config.* (before defaults are merged in). Kept so the
  // BasicExecutor self-health-check can tell which entries the user actually wrote
  // versus values that getModulesFromConfig filled in from defaults. ScanExecutor
  // also reads rawConfig.scan: scan has no config handler (the wizard serialises
  // config with JSON.stringify, which cannot carry an adapter's function), so it
  // is not in `modules` below.
  rawConfig?: QoqConfig;
  modules: {
    periodic?: { every: number; tools: string[] };
    prettier?: IModulePrettierConfig;
    eslint?: IModuleEslintConfig[];
    jscpd?: IModuleJscpdConfig;
    knip?: IModuleKnipConfig;
    stylelint?: TModuleStylelintConfig;
    structurelint?: TModuleStructurelintConfig;
    skillslint?: IModuleSkillslintConfig;
    justifyDisable?: IModuleJustifyDisableConfig;
  };
}

export type TConcurrencyOption = 'auto' | 'off' | number;

export interface IExecuteStagedOptions {
  ci?: boolean;
  disableCache?: boolean;
  skipOutdated?: boolean;
  skipCheckEngine?: boolean;
  skipCheckTarget?: boolean;
  skipPrettier?: boolean;
  skipJscpd?: boolean;
  skipKnip?: boolean;
  skipEslint?: boolean;
  skipStylelint?: boolean;
  skipStructurelint?: boolean;
  skipSkillslint?: boolean;
  skipJustifyDisable?: boolean;
  warmup?: boolean;
  silent?: boolean;
  configHints?: boolean;
  production?: boolean;
  graph?: boolean;
  json?: string;
  output: string;
  // @todo cac hands the raw flag over, so any string can arrive; the named union shows the accepted values
  // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
  concurrency?: TConcurrencyOption | string;
}

export interface IExecuteOptions extends IExecuteStagedOptions {
  init?: boolean;
  fix?: boolean;
}

export interface IExecutorOptions extends IExecuteStagedOptions {
  fix: boolean;
  disableCache: boolean;
  concurrency: TConcurrencyOption;
}
