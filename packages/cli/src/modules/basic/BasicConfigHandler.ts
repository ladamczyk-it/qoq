// @todo prompts.prompt is untyped
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { getPackageJson, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';
import prompts from 'prompts';

import { DEFAULT_SRC } from '../../helpers/constants.ts';
import { EConfigType, QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { EslintConfigHandler } from '../eslint/EslintConfigHandler.ts';
import { getFormatConfigPath } from '../format/types.ts';
import { StylelintConfigHandler } from '../stylelint/StylelintConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

export class BasicConfigHandler extends AbstractConfigHandler {
  static readonly CONFIG_FILE_DIR = resolveCwdRelativePath('/');

  async getPrompts(): Promise<void> {
    const { srcPath, configType }: { srcPath: string; configType: EConfigType } =
      await prompts.prompt([
        {
          type: 'text',
          name: 'srcPath',
          message: `What's your project source path (from project root dir)?`,
          initial: DEFAULT_SRC,
        },
        {
          type: 'select',
          name: 'configType',
          message: 'In what format should we create config file?',
          choices: [
            { title: EConfigType.CJS, value: EConfigType.CJS },
            { title: EConfigType.ESM, value: EConfigType.ESM },
          ],
        },
      ]);

    this.modulesConfig.srcPath = srcPath;
    this.modulesConfig.configType = configType;
  }

  getConfigFromModules(): QoqConfig {
    const { srcPath, configPaths } = this.modulesConfig;

    if (srcPath !== DEFAULT_SRC) {
      this.config.srcPath = srcPath;
    }

    // No default: `false` has to be written too, or the consent prompt returns
    // on the next run.
    if (this.modulesConfig.stats !== undefined) {
      this.config.stats = this.modulesConfig.stats;
    }

    // The wizard reads no config first, so it has no paths to keep.
    if (configPaths) {
      const { eslint, format, stylelint } = configPaths;

      this.config.configPaths = {};

      if (eslint !== EslintConfigHandler.CONFIG_FILE_PATH) {
        this.config.configPaths.eslint = eslint;
      }

      if (format !== getFormatConfigPath(this.modulesConfig.modules.format?.engine)) {
        this.config.configPaths.format = format;
      }

      if (stylelint !== StylelintConfigHandler.CONFIG_FILE_PATH) {
        this.config.configPaths.stylelint = stylelint;
      }

      if (Object.keys(this.config.configPaths).length === 0) {
        delete this.config.configPaths;
      }
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    this.modulesConfig.srcPath = this.config.srcPath ?? DEFAULT_SRC;

    // Only when answered: an `undefined` assignment would still create the key,
    // and "not asked yet" has to stay distinguishable from "declined".
    if (this.config.stats !== undefined) {
      this.modulesConfig.stats = this.config.stats;
    }

    if (this.config.hints !== undefined) {
      this.modulesConfig.hints = this.config.hints;
    }

    this.modulesConfig.configPaths = {
      eslint: this.config.configPaths?.eslint ?? EslintConfigHandler.CONFIG_FILE_PATH,
      format: this.config.configPaths?.format ?? getFormatConfigPath(this.config.format?.engine),
      stylelint: this.config.configPaths?.stylelint ?? StylelintConfigHandler.CONFIG_FILE_PATH,
    };

    this.modulesConfig.configType =
      (this.config.configType && EConfigType[this.config.configType]) ??
      (getPackageJson()?.type === 'module' ? EConfigType.ESM : EConfigType.CJS);

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    this.packages = ['@ladamczyk/qoq-cli'];

    return super.getPackages();
  }
}
