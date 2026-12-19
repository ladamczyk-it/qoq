// @todo prompts.prompt is untyped
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { readFileSync } from 'fs';

import { getPackageJson, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';
import c from 'picocolors';
import prompts from 'prompts';
import isEqual from 'react-fast-compare';

import { formatCode } from '../../helpers/formatCode.ts';
import { EConfigType, QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

import { EModulesPrettier, FORMAT_ENGINES, TFormatEngine } from './types.ts';

export class FormatConfigHandler extends AbstractConfigHandler {
  static readonly CONFIG_FILE_PATH = FORMAT_ENGINES.prettier.configPath;

  async getPrompts(): Promise<void> {
    const {
      formatEngine,
      prettierSources,
    }: {
      formatEngine?: TFormatEngine;
      prettierSources: string[];
    } = await prompts.prompt([
      {
        type: 'select',
        name: 'formatEngine',
        message: c.reset('What formatter should we use?'),
        choices: [
          { title: 'Select a formatter', disabled: true },
          { title: 'Prettier', value: 'prettier' },
          { title: 'Oxfmt', value: 'oxfmt' },
        ],
      },
      {
        type: 'toggle',
        name: 'otherSources',
        message: 'Should we format other paths than sources?',
        initial: false,
        active: c.green('yes'),
        inactive: c.red('no'),
      },
      {
        type: (prev: boolean) => (prev ? 'list' : null),
        name: 'prettierSources',
        message: 'Provide paths (from project root dir), space " " separated',
        separator: ' ',
      },
    ]);

    // A cancelled prompt leaves no answer; throwing here comes before any config is written.
    if (!formatEngine) {
      throw new Error('No formatter selected, setup aborted.');
    }

    const { srcPath } = this.modulesConfig;

    this.modulesConfig.modules.format = {
      engine: formatEngine,
      sources: prettierSources ? prettierSources.filter((entry) => !!entry) : [srcPath],
    };

    // Both read the path of the engine stored above.
    this.warnIfConfigFileExists();
    this.writeConfigFile(this.getConfigFileContent());
  }

  getConfigFromModules(): QoqConfig {
    const {
      srcPath,
      modules: { format },
    } = this.modulesConfig;

    if (format) {
      const { engine, sources } = format;

      this.config.format = { engine, ...(!isEqual(sources, [srcPath]) && { sources }) };
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    const { srcPath, modules } = this.modulesConfig;

    const engine = this.config.format?.engine ?? 'prettier';

    modules.format = {
      engine,
      sources: this.config.format?.sources ?? [srcPath],
    };

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    if (this.getEngine() === 'oxfmt') {
      this.packages = [FORMAT_ENGINES.oxfmt.templatePackage, 'oxfmt'];

      return super.getPackages();
    }

    if (this.configFileExists()) {
      try {
        const configFileContent = readFileSync(this.getConfigFilePath(), 'utf-8');

        this.packages = [
          `@ladamczyk/${
            configFileContent.includes(EModulesPrettier.PRETTIER_WITH_JSON_SORT)
              ? EModulesPrettier.PRETTIER_WITH_JSON_SORT
              : EModulesPrettier.PRETTIER
          }`,
        ];
      } catch {
        this.packages = [FORMAT_ENGINES.prettier.templatePackage];
      }
    } else {
      this.packages = [FORMAT_ENGINES.prettier.templatePackage];
    }

    return super.getPackages();
  }

  protected getConfigFilePath(): string {
    return resolveCwdRelativePath(FORMAT_ENGINES[this.getEngine()].configPath);
  }

  private getEngine(): TFormatEngine {
    return this.modulesConfig.modules.format?.engine ?? 'prettier';
  }

  private getConfigFileContent(): string {
    const { templatePackage } = FORMAT_ENGINES[this.getEngine()];

    if (this.getEngine() === 'prettier') {
      return `"${templatePackage}"`;
    }

    return formatCode(this.getModuleType(), { config: templatePackage }, [], 'config');
  }

  // oxfmt loads a .ts config by the package's "type" and leaves files unformatted on a mismatch.
  // Without a "type" both syntaxes load, so the wizard's pick stands.
  private getModuleType(): EConfigType {
    const type = getPackageJson()?.type;

    if (type === 'commonjs') {
      return EConfigType.CJS;
    }

    return type === 'module' ? EConfigType.ESM : this.modulesConfig.configType;
  }
}
