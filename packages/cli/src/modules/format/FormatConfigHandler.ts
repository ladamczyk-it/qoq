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

    this.writeConfigFile(`"${FORMAT_ENGINES.prettier.templatePackage}"`);

    const { srcPath } = this.modulesConfig;

    this.modulesConfig.modules.format = {
      engine: formatEngine,
      sources: prettierSources ? prettierSources.filter((entry) => !!entry) : [srcPath],
    };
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

    // `oxfmt` is accepted by the config type before this module knows the engine.
    const engine = (this.config.format?.engine ?? 'prettier') as TFormatEngine;

    modules.format = {
      engine,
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
