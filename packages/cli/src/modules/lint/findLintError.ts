import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { EModulesOxlint, IModuleLintConfig, LINT_ENGINES } from './types.ts';

// The first oxlint layers, replaced by presets named like the ESLint ones.
const REPLACED_OXLINT_TEMPLATES: Record<string, string[]> = {
  'qoq-oxlint-react': [EModulesOxlint.OXLINT_JS_REACT, EModulesOxlint.OXLINT_TS_REACT],
  'qoq-oxlint-jest': [EModulesOxlint.OXLINT_JS_JEST, EModulesOxlint.OXLINT_TS_JEST],
  'qoq-oxlint-vitest': [EModulesOxlint.OXLINT_JS_VITEST, EModulesOxlint.OXLINT_TS_VITEST],
  'qoq-oxlint-rtl': [
    EModulesOxlint.OXLINT_JS_JEST_RTL,
    EModulesOxlint.OXLINT_JS_VITEST_RTL,
    EModulesOxlint.OXLINT_TS_JEST_RTL,
    EModulesOxlint.OXLINT_TS_VITEST_RTL,
  ],
};

const findReplacedTemplateError = (configs: IModuleLintConfig[] = []): string | undefined => {
  const messages = [...new Set(configs.map(({ template }) => template as string | undefined))]
    .filter((template) => template && Object.hasOwn(REPLACED_OXLINT_TEMPLATES, template))
    .map((template) => {
      const replacements = REPLACED_OXLINT_TEMPLATES[template as string]
        ?.map((name) => `\`${name}\``)
        .join(' or ');

      return `\`${template}\` was replaced: use ${replacements}, which already include the layers they build on.`;
    });

  return messages.length ? messages.join('\n') : undefined;
};

export const findRenamedLintKeyError = ({ rawConfig }: IModulesConfig): string | undefined => {
  const messages = [
    rawConfig &&
      'eslint' in rawConfig &&
      "`eslint` was renamed: use `lint: { engine: 'eslint', configs }`.",
    rawConfig?.configPaths &&
      'eslint' in rawConfig.configPaths &&
      '`configPaths.eslint` was renamed to `configPaths.lint`.',
  ].filter(Boolean);

  return messages.length ? messages.join('\n') : undefined;
};

export const findLintError = (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions
): string | undefined => {
  // The IDE/postinstall shortcut must not fail on a config problem a real run reports.
  if (options.warmup) {
    return undefined;
  }

  const renamedKeyError = findRenamedLintKeyError(modulesConfig);

  if (renamedKeyError) {
    return renamedKeyError;
  }

  // Omitting `lint.engine` defaults to eslint; only reject an unknown value.
  const { lint } = modulesConfig.rawConfig ?? modulesConfig.modules;
  const engine = lint?.engine;

  if (engine !== undefined && !Object.hasOwn(LINT_ENGINES, engine)) {
    return `Invalid \`lint.engine\`: ${JSON.stringify(engine)}. Allowed values: ${Object.keys(LINT_ENGINES).join(', ')}.`;
  }

  return findReplacedTemplateError(lint?.configs);
};
