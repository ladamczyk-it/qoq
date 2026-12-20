import {
  getPackageInfo,
  getPackageJson,
  isPackageInstalled,
  resolveCwdRelativePath,
} from '@ladamczyk/qoq-utils';
import c from 'picocolors';
import prompts from 'prompts';

import { omitStartingDotFromPath } from '../../helpers/common.ts';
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

const getFileExtPattern = (hasTs: boolean, hasReact: boolean): string => {
  if (hasTs && hasReact) {
    return '{js,jsx,ts,tsx}';
  }

  if (hasTs) {
    return '{js,ts}';
  }

  return hasReact ? '{js,jsx}' : 'js';
};

export class LintConfigHandler extends AbstractConfigHandler {
  static readonly CONFIG_FILE_PATH = LINT_ENGINES.eslint.configPath;

  async getPrompts(): Promise<void> {
    let isCancelled = false;
    const { lintEngine }: { lintEngine?: TLintEngine } = await prompts(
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

    const configs =
      lintEngine === 'oxlint' ? await this.promptOxlintConfigs() : await this.promptEslintConfigs();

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

  private async promptEslintConfigs(): Promise<
    { template: TLintTemplate; files: string[]; ignores: string[] }[]
  > {
    const isTypeScriptInstalled = isPackageInstalled('typescript');
    const isReactInstalled = isPackageInstalled('react');
    const isJestInstalled = isPackageInstalled('jest');
    const isVitestInstalled = isPackageInstalled('vitest');
    let isCancelled = false;

    const { eslintPackages }: { eslintPackages?: EModulesEslint[] } = await prompts(
      [
        {
          type: 'toggle',
          name: 'eslint',
          message: c.reset(`Do You use ${c.green('TypeScript')} in Your project?`),
          initial: isTypeScriptInstalled,
          active: c.green('yes'),
          inactive: c.red('no'),
        },
        {
          type: (prev: boolean) => (prev ? 'multiselect' : null),
          name: 'eslintPackages',
          message: 'What options should we use?',
          choices: [
            {
              title: 'Basic TypeScript only',
              value: EModulesEslint.ESLINT_V9_TS,
              selected: isTypeScriptInstalled && !isReactInstalled,
            },
            {
              title: 'TypeScript + React',
              value: EModulesEslint.ESLINT_V9_TS_REACT,
              selected: isTypeScriptInstalled && isReactInstalled,
            },
            {
              title: 'TypeScript + Jest',
              value: EModulesEslint.ESLINT_V9_TS_JEST,
              selected: isTypeScriptInstalled && isJestInstalled,
            },
            {
              title: 'TypeScript + Vitest',
              value: EModulesEslint.ESLINT_V9_TS_VITEST,
              selected: isTypeScriptInstalled && isVitestInstalled,
            },
          ],
          min: 1,
        },
        {
          type: (prev: boolean) => (!prev ? 'multiselect' : null),
          name: 'eslintPackages',
          message: 'What options should we use?',
          choices: [
            {
              title: 'Basic JavaScript only',
              value: EModulesEslint.ESLINT_V9_JS,
              selected: !isTypeScriptInstalled && !isReactInstalled,
            },
            {
              title: 'JavaScript + React',
              value: EModulesEslint.ESLINT_V9_JS_REACT,
              selected: !isTypeScriptInstalled && isReactInstalled,
            },
            {
              title: 'JavaScript + Jest',
              value: EModulesEslint.ESLINT_V9_JS_JEST,
              selected: !isTypeScriptInstalled && isJestInstalled,
            },
            {
              title: 'JavaScript + Vitest',
              value: EModulesEslint.ESLINT_V9_JS_VITEST,
              selected: !isTypeScriptInstalled && isVitestInstalled,
            },
          ],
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

    if (!eslintPackages?.length) {
      throw new Error('No ESLint config selected, setup aborted.');
    }

    const { srcPath } = this.modulesConfig;
    const lintSrcPath = omitStartingDotFromPath(srcPath);
    const initialPatternsByTemplate: Partial<
      Record<EModulesEslint, { files: string; ignores: string }>
    > = {
      [EModulesEslint.ESLINT_V9_JS]: {
        files: `${lintSrcPath}/**/*.js`,
        ignores: '**/*.spec.js',
      },
      [EModulesEslint.ESLINT_V9_JS_REACT]: {
        files: `${lintSrcPath}/**/*.{js,jsx}`,
        ignores: '**/*.spec.js',
      },
      [EModulesEslint.ESLINT_V9_TS]: {
        files: `${lintSrcPath}/**/*.{js,ts}`,
        ignores: '**/*.spec.{js,ts}',
      },
      [EModulesEslint.ESLINT_V9_TS_REACT]: {
        files: `${lintSrcPath}/**/*.{js,jsx,ts,tsx}`,
        ignores: '**/*.spec.{js,ts}',
      },
      [EModulesEslint.ESLINT_V9_JS_JEST]: {
        files: `${lintSrcPath}/**/*.spec.js`,
        ignores: '',
      },
      [EModulesEslint.ESLINT_V9_JS_VITEST]: {
        files: `${lintSrcPath}/**/*.spec.js`,
        ignores: '',
      },
      [EModulesEslint.ESLINT_V9_TS_JEST]: {
        files: `${lintSrcPath}/**/*.spec.{js,ts}`,
        ignores: '',
      },
      [EModulesEslint.ESLINT_V9_TS_VITEST]: {
        files: `${lintSrcPath}/**/*.spec.{js,ts}`,
        ignores: '',
      },
    };

    const result: { template: TLintTemplate; files: string[]; ignores: string[] }[] = [];

    for (const pkg of eslintPackages) {
      result.push(await this.promptFilePatterns(pkg, initialPatternsByTemplate[pkg]));
    }

    return result;
  }

  private async promptOxlintConfigs(): Promise<
    { template: TLintTemplate; files: string[]; ignores: string[] }[]
  > {
    const isTypeScriptInstalled = isPackageInstalled('typescript');
    const isReactInstalled = isPackageInstalled('react');
    const isJestInstalled = isPackageInstalled('jest');
    const isVitestInstalled = isPackageInstalled('vitest');
    const isRtlInstalled = isPackageInstalled('@testing-library/react');

    let isCancelled = false;
    const { oxlintPackages }: { oxlintPackages?: EModulesOxlint[] } = await prompts(
      [
        {
          type: 'multiselect',
          name: 'oxlintPackages',
          message: 'What Oxlint layers should we enable?',
          choices: [
            {
              title: 'JavaScript base (core + import + sonarjs)',
              value: EModulesOxlint.OXLINT_JS,
              selected: true,
            },
            {
              title: 'TypeScript (native + type-aware via oxlint-tsgolint)',
              value: EModulesOxlint.OXLINT_TS,
              selected: isTypeScriptInstalled,
            },
            {
              title: 'React (native + compat)',
              value: EModulesOxlint.OXLINT_REACT,
              selected: isReactInstalled,
            },
            {
              title: 'Jest (native)',
              value: EModulesOxlint.OXLINT_JEST,
              selected: isJestInstalled,
            },
            {
              title: 'Vitest (native)',
              value: EModulesOxlint.OXLINT_VITEST,
              selected: isVitestInstalled,
            },
            {
              title: 'Testing Library / RTL (jsPlugins)',
              value: EModulesOxlint.OXLINT_RTL,
              selected: isRtlInstalled,
            },
          ],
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

    if (!oxlintPackages?.length) {
      throw new Error('No Oxlint layers selected, setup aborted.');
    }

    const { srcPath } = this.modulesConfig;
    const lintSrcPath = omitStartingDotFromPath(srcPath);
    const hasTs = oxlintPackages.includes(EModulesOxlint.OXLINT_TS);
    const hasReact = oxlintPackages.includes(EModulesOxlint.OXLINT_REACT);
    const ext = getFileExtPattern(hasTs, hasReact);

    const initialPatternsByTemplate: Record<EModulesOxlint, { files: string; ignores: string }> = {
      [EModulesOxlint.OXLINT_JS]: {
        files: `${lintSrcPath}/**/*.${ext}`,
        ignores: `**/*.spec.${ext}`,
      },
      [EModulesOxlint.OXLINT_TS]: {
        files: `${lintSrcPath}/**/*.{ts,tsx}`,
        ignores: '**/*.spec.{ts,tsx}',
      },
      [EModulesOxlint.OXLINT_REACT]: {
        files: `${lintSrcPath}/**/*.{jsx,tsx}`,
        ignores: '',
      },
      [EModulesOxlint.OXLINT_JEST]: {
        files: `${lintSrcPath}/**/*.spec.${ext}`,
        ignores: '',
      },
      [EModulesOxlint.OXLINT_VITEST]: {
        files: `${lintSrcPath}/**/*.spec.${ext}`,
        ignores: '',
      },
      [EModulesOxlint.OXLINT_RTL]: {
        files: `${lintSrcPath}/**/*.spec.${ext}`,
        ignores: '',
      },
    };

    const result: { template: TLintTemplate; files: string[]; ignores: string[] }[] = [];

    for (const pkg of oxlintPackages) {
      result.push(await this.promptFilePatterns(pkg, initialPatternsByTemplate[pkg]));
    }

    return result;
  }

  private async promptFilePatterns(
    template: TLintTemplate,
    initial: { files: string; ignores: string } = { files: '', ignores: '' }
  ): Promise<{ template: TLintTemplate; files: string[]; ignores: string[] }> {
    process.stderr.write(c.green(`\nProvide configuration for ${template} checks:\n`));

    let isCancelled = false;
    const { files, ignores }: { files?: string[]; ignores?: string[] } = await prompts(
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
      }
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
