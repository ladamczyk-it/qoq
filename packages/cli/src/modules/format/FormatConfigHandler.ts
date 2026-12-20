// @todo prompts.prompt is untyped
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { existsSync, readFileSync } from 'fs';

import { getPackageInfo, getPackageJson, resolveCwdRelativePath } from '@ladamczyk/qoq-utils';
import c from 'picocolors';
import prompts from 'prompts';
import isEqual from 'react-fast-compare';

import { WizardCancelledError } from '../../helpers/exceptions/WizardCancelledError.ts';
import { formatCode } from '../../helpers/formatCode.ts';
import { EConfigType, QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

import {
  DEFAULT_FORMAT_ENGINE,
  EModulesPrettier,
  FORMAT_ENGINES,
  OXFMT_VERSION,
  TFormatEngine,
} from './types.ts';

export class FormatConfigHandler extends AbstractConfigHandler {
  async getPrompts(): Promise<void> {
    let isCancelled = false;
    const {
      formatEngine,
      formatSources,
    }: {
      formatEngine?: TFormatEngine;
      formatSources: string[];
    } = await prompts.prompt(
      [
        {
          type: 'select',
          name: 'formatEngine',
          message: c.reset('What formatter should we use?'),
          initial: 0,
          choices: [
            { title: 'Oxfmt', value: 'oxfmt' },
            {
              title: 'Prettier',
              value: 'prettier',
              description:
                "At least 10x slower, still valid if you can't use Rust in your environment",
            },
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
          name: 'formatSources',
          message: 'Provide paths (from project root dir), space " " separated',
          separator: ' ',
        },
      ],
      {
        onCancel: () => {
          isCancelled = true;
        },
      }
    );

    // A cancelled prompt leaves no answer; throwing here comes before any config is written.
    // Cancelling a follow-up question keeps the earlier answers, so only onCancel can tell.
    if (isCancelled) {
      throw new WizardCancelledError('Setup cancelled, no config written.');
    }

    if (!formatEngine) {
      throw new Error('No formatter selected, setup aborted.');
    }

    const { srcPath } = this.modulesConfig;

    this.modulesConfig.modules.format = {
      engine: formatEngine,
      sources: formatSources ? formatSources.filter((entry) => !!entry) : [srcPath],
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
      const customEngine = engine !== DEFAULT_FORMAT_ENGINE;
      const customSources = !isEqual(sources, [srcPath]);

      if (customEngine || customSources) {
        this.config.format = {
          ...(customEngine && { engine }),
          ...(customSources && { sources }),
        };
      }
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    const { srcPath, modules } = this.modulesConfig;

    const engine = this.config.format?.engine ?? DEFAULT_FORMAT_ENGINE;

    modules.format = {
      engine,
      sources: this.config.format?.sources ?? [srcPath],
    };

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    if (this.getEngine() === 'oxfmt') {
      this.packages = [
        FORMAT_ENGINES.oxfmt.templatePackage,
        ...(this.isOxfmtPinInstalled() ? [] : [`oxfmt@${OXFMT_VERSION}`]),
      ];

      return super.getPackages();
    }

    const configFilePath = resolveCwdRelativePath(this.modulesConfig.configPaths.format);

    if (existsSync(configFilePath)) {
      try {
        const configFileContent = readFileSync(configFilePath, 'utf-8');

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

  private isOxfmtPinInstalled(): boolean {
    try {
      return getPackageInfo('oxfmt').version === OXFMT_VERSION;
    } catch {
      return false;
    }
  }

  private getEngine(): TFormatEngine {
    return this.modulesConfig.modules.format?.engine ?? DEFAULT_FORMAT_ENGINE;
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
