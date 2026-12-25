import {
  getPackageInfo,
  getPackageJson,
  isPackageInstalled,
  resolveCwdRelativePath,
} from '@ladamczyk/qoq-utils';
import c from 'picocolors';

import { ask } from '../../helpers/wizard.ts';
import { capitalizeFirstLetter, omitStartingDotFromPath } from '../../helpers/common.ts';
import { WizardCancelledError } from '../../helpers/exceptions/WizardCancelledError.ts';
import { formatCode } from '../../helpers/formatCode.ts';
import { EConfigType, QoqConfig } from '../../helpers/types.ts';
import { AbstractConfigHandler } from '../abstract/AbstractConfigHandler.ts';
import { IModulesConfig } from '../types.ts';

import {
  DEFAULT_LINT_ENGINE,
  EModulesEslint,
  EModulesOxlint,
  LINT_ENGINES,
  OXLINT_VERSION,
  TLintEngine,
  TLintTemplate,
} from './types.ts';

type TVariant = TLintTemplate extends infer T
  ? T extends `qoq-oxlint-${infer V}`
    ? V
    : never
  : never;

const getVariantChoices = (language: 'js' | 'ts', isPreselected: boolean) => {
  const name = language === 'ts' ? 'TypeScript' : 'JavaScript';
  const hasReact = isPackageInstalled('react');
  const hasRtl = isPackageInstalled('@testing-library/react');
  const testChoices = (['jest', 'vitest'] as const).flatMap((runner) => {
    const title = `${name} + ${capitalizeFirstLetter(runner)}`;
    const isSelected = isPreselected && isPackageInstalled(runner);

    return [
      { title, value: `${language}-${runner}`, selected: isSelected && !hasRtl },
      {
        title: `${title} + Testing Library`,
        value: `${language}-${runner}-rtl`,
        selected: isSelected && hasRtl,
      },
    ];
  });

  return [
    { title: `Basic ${name} only`, value: language, selected: isPreselected && !hasReact },
    { title: `${name} + React`, value: `${language}-react`, selected: isPreselected && hasReact },
    ...testChoices,
  ];
};

export class LintConfigHandler extends AbstractConfigHandler {
  static readonly CONFIG_FILE_PATH = LINT_ENGINES.eslint.configPath;

  async getPrompts(): Promise<void> {
    let isCancelled = false;
    const { lintEngine }: { lintEngine?: TLintEngine } = await ask(
      [
        {
          type: 'select',
          name: 'lintEngine',
          message: c.reset('What linter should we use?'),
          initial: 0,
          choices: [
            { title: 'ESLint', value: 'eslint' },
            {
              title: 'Oxlint',
              value: 'oxlint',
              description:
                'Much faster Rust linter; check qoq-oxlint-* READMEs for omitted ESLint rules',
            },
          ],
        },
      ],
      {
        onCancel: () => {
          isCancelled = true;
        },
      }
    );

    if (isCancelled) {
      throw new WizardCancelledError('Setup cancelled, no config written.');
    }

    if (!lintEngine) {
      throw new Error('No linter selected, setup aborted.');
    }

    const configs = await this.promptConfigs(lintEngine);

    this.modulesConfig.modules.lint = {
      engine: lintEngine,
      configs,
    };

    // Both read the path of the engine stored above.
    this.warnIfConfigFileExists();
    this.writeConfigFile(this.getConfigFileContent());
  }

  getConfigFromModules(): QoqConfig {
    const {
      modules: { lint },
    } = this.modulesConfig;

    if (lint) {
      const customEngine = lint.engine !== DEFAULT_LINT_ENGINE;
      const { configs } = lint;

      this.config.lint = {
        ...(customEngine && { engine: lint.engine }),
        ...(configs && { configs }),
      };
    }

    return super.getConfigFromModules();
  }

  getModulesFromConfig(): IModulesConfig {
    const { lint } = this.config;
    const engine = lint?.engine ?? DEFAULT_LINT_ENGINE;

    this.modulesConfig.modules.lint = {
      engine,
      ...(lint?.configs && { configs: lint.configs }),
    };

    return super.getModulesFromConfig();
  }

  getPackages(): string[] {
    const engine = this.getEngine();
    const configs = this.modulesConfig.modules.lint?.configs ?? [];

    if (engine === 'oxlint') {
      const templates = configs
        .filter((config) => config.template && config.template !== String(EModulesOxlint.OXLINT_JS))
        .map((config) => `@ladamczyk/${config.template}`);
      const selected =
        templates.length > 0 ? templates : [`@ladamczyk/${EModulesOxlint.OXLINT_JS}`];

      this.packages = [
        ...selected,
        ...(this.isOxlintPinInstalled() ? [] : [`oxlint@${OXLINT_VERSION}`]),
      ];

      return super.getPackages();
    }

    const templates = configs
      .filter(
        (config) => config.template && config.template !== String(EModulesEslint.ESLINT_V9_JS)
      )
      .map((config) => `@ladamczyk/${config.template}`);

    this.packages =
      templates.length > 0 ? templates : [`@ladamczyk/${EModulesEslint.ESLINT_V9_JS}`];

    return super.getPackages();
  }

  protected getConfigFilePath(): string {
    return resolveCwdRelativePath(LINT_ENGINES[this.getEngine()].configPath);
  }

  private getEngine(): TLintEngine {
    return this.modulesConfig.modules.lint?.engine ?? DEFAULT_LINT_ENGINE;
  }

  private isOxlintPinInstalled(): boolean {
    try {
      return getPackageInfo('oxlint').version === OXLINT_VERSION;
    } catch {
      return false;
    }
  }

  private getConfigFileContent(): string {
    if (this.getEngine() === 'oxlint') {
      return formatCode(
        this.getOxlintModuleType(),
        {
          config: `@ladamczyk/qoq-cli/bin/oxlint.config.${this.modulesConfig.configType === EConfigType.ESM ? 'm' : 'c'}js`,
        },
        [],
        'config'
      );
    }

    return formatCode(
      this.modulesConfig.configType,
      {
        config: `@ladamczyk/qoq-cli/bin/eslint.config.${this.modulesConfig.configType === EConfigType.ESM ? 'm' : 'c'}js`,
      },
      [],
      'config'
    );
  }

  // oxlint loads a .ts config by the package's "type"; align generated syntax accordingly.
  private getOxlintModuleType(): EConfigType {
    const type = getPackageJson()?.type;

    if (type === 'commonjs') {
      return EConfigType.CJS;
    }

    return type === 'module' ? EConfigType.ESM : this.modulesConfig.configType;
  }

  private async promptConfigs(
    engine: TLintEngine
  ): Promise<{ template: TLintTemplate; files: string[]; ignores: string[] }[]> {
    const prefix = engine === 'oxlint' ? 'qoq-oxlint' : 'qoq-eslint-v9';
    const isTypeScriptInstalled = isPackageInstalled('typescript');
    let isCancelled = false;

    const { variants }: { variants?: TVariant[] } = await ask(
      [
        {
          type: 'toggle',
          name: 'typescript',
          message: c.reset(`Do You use ${c.green('TypeScript')} in Your project?`),
          initial: isTypeScriptInstalled,
          active: c.green('yes'),
          inactive: c.red('no'),
        },
        {
          type: (prev: boolean) => (prev ? 'multiselect' : null),
          name: 'variants',
          message: 'What options should we use?',
          choices: getVariantChoices('ts', isTypeScriptInstalled),
          min: 1,
        },
        {
          type: (prev: boolean) => (!prev ? 'multiselect' : null),
          name: 'variants',
          message: 'What options should we use?',
          choices: getVariantChoices('js', !isTypeScriptInstalled),
          min: 1,
        },
      ],
      {
        onCancel: () => {
          isCancelled = true;
        },
      }
    );

    if (isCancelled) {
      throw new WizardCancelledError('Setup cancelled, no config written.');
    }

    if (!variants?.length) {
      throw new Error('No lint config selected, setup aborted.');
    }

    const { srcPath } = this.modulesConfig;
    const lintSrcPath = omitStartingDotFromPath(srcPath);
    const initialPatterns: Record<TVariant, { files: string; ignores: string }> = {
      js: {
        files: `${lintSrcPath}/**/*.js`,
        ignores: '**/*.spec.js',
      },
      'js-react': {
        files: `${lintSrcPath}/**/*.{js,jsx}`,
        ignores: '**/*.spec.js',
      },
      ts: {
        files: `${lintSrcPath}/**/*.{js,ts}`,
        ignores: '**/*.spec.{js,ts}',
      },
      'ts-react': {
        files: `${lintSrcPath}/**/*.{js,jsx,ts,tsx}`,
        ignores: '**/*.spec.{js,ts}',
      },
      'js-jest': {
        files: `${lintSrcPath}/**/*.spec.js`,
        ignores: '',
      },
      'js-vitest': {
        files: `${lintSrcPath}/**/*.spec.js`,
        ignores: '',
      },
      'ts-jest': {
        files: `${lintSrcPath}/**/*.spec.{js,ts}`,
        ignores: '',
      },
      'ts-vitest': {
        files: `${lintSrcPath}/**/*.spec.{js,ts}`,
        ignores: '',
      },
      'js-jest-rtl': {
        files: `${lintSrcPath}/**/*.spec.{js,jsx}`,
        ignores: '',
      },
      'js-vitest-rtl': {
        files: `${lintSrcPath}/**/*.spec.{js,jsx}`,
        ignores: '',
      },
      'ts-jest-rtl': {
        files: `${lintSrcPath}/**/*.spec.{js,jsx,ts,tsx}`,
        ignores: '',
      },
      'ts-vitest-rtl': {
        files: `${lintSrcPath}/**/*.spec.{js,jsx,ts,tsx}`,
        ignores: '',
      },
    };

    const result: { template: TLintTemplate; files: string[]; ignores: string[] }[] = [];

    for (const variant of variants) {
      result.push(await this.promptFilePatterns(`${prefix}-${variant}`, initialPatterns[variant]));
    }

    return result;
  }

  private async promptFilePatterns(
    template: TLintTemplate,
    initial: { files: string; ignores: string } = { files: '', ignores: '' }
  ): Promise<{ template: TLintTemplate; files: string[]; ignores: string[] }> {
    process.stderr.write(c.green(`\nProvide configuration for ${template} checks:\n`));

    let isCancelled = false;
    const { files, ignores }: { files?: string[]; ignores?: string[] } = await ask(
      [
        {
          type: 'list',
          name: 'files',
          message: 'Provide files paths (from project root dir), space " " separated',
          separator: ' ',
          initial: initial.files || false,
        },
        {
          type: 'list',
          name: 'ignores',
          message: 'Provide ignore paths (from project root dir), space " " separated',
          separator: ' ',
          initial: initial.ignores || false,
        },
      ],
      {
        onCancel: () => {
          isCancelled = true;
        },
      },
      template
    );

    if (isCancelled) {
      throw new WizardCancelledError('Setup cancelled, no config written.');
    }

    return {
      template,
      files: (files ?? []).filter((entry) => !!entry),
      ignores: (ignores ?? []).filter((entry) => !!entry),
    };
  }
}
