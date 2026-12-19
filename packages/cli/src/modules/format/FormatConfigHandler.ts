// @todo prompts.prompt is untyped
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { readFileSync } from 'fs';

import c from 'picocolors';
import prompts from 'prompts';
import isEqual from 'react-fast-compare';

import { QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

import { EModulesPrettier, FORMAT_ENGINES, TFormatEngine } from './types.ts';

export class FormatConfigHandler extends AbstractConfigHandler {
  static readonly CONFIG_FILE_PATH = FORMAT_ENGINES.prettier.configPath;

  async getPrompts(): Promise<void> {
    this.warnIfConfigFileExists();

    const {
      prettierPackage,
      prettierSources,
    }: {
      prettierPackage: EModulesPrettier;
      prettierSources: string[];
    } = await prompts.prompt([
      {
        type: 'select',
        name: 'prettierPackage',
        message: c.reset(`What options should we use for ${c.green('Prettier')}?`),
        choices: [
          { title: 'Basic Prettier', value: EModulesPrettier.PRETTIER },
          { title: 'Prettier with JSON sort', value: EModulesPrettier.PRETTIER_WITH_JSON_SORT },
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

    this.writeConfigFile(`"${prettierPackage}"`);

    const { srcPath } = this.modulesConfig;

    this.modulesConfig.modules.format = {
      sources: prettierSources ? prettierSources.filter((entry) => !!entry) : [srcPath],
    };
  }

  getConfigFromModules(): QoqConfig {
    const {
      srcPath,
      modules: { format },
    } = this.modulesConfig;

    if (format) {
      const { engine = 'prettier', sources } = format;

      this.config.format = { engine, ...(!isEqual(sources, [srcPath]) && { sources }) };
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    const { srcPath, modules } = this.modulesConfig;

    // `oxfmt` is accepted by the config type before this module knows the engine.
    const engine = this.config.format?.engine as TFormatEngine | undefined;

    modules.format = {
      ...(engine && { engine }),
      sources: this.config.format?.sources ?? [srcPath],
    };

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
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
}
