import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { LINT_ENGINES } from './types.ts';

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
  const engine = (modulesConfig.rawConfig ?? modulesConfig.modules).lint?.engine;

  if (engine === undefined) {
    return undefined;
  }

  if (!Object.hasOwn(LINT_ENGINES, engine)) {
    return `Invalid \`lint.engine\`: ${JSON.stringify(engine)}. Allowed values: ${Object.keys(LINT_ENGINES).join(', ')}.`;
  }

  return undefined;
};
