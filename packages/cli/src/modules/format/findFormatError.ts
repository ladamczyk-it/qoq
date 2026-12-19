import { selectTool } from '../runner/toolRegistry.ts';
import { IExecutorOptions, IModulesConfig } from '../types.ts';

import { FORMAT_ENGINES } from './types.ts';

export const findRenamedKeyError = ({ rawConfig }: IModulesConfig): string | undefined => {
  const messages = [
    rawConfig &&
      'prettier' in rawConfig &&
      "`prettier` was renamed: use `format: { engine: 'prettier', sources }`.",
    rawConfig?.configPaths &&
      'prettier' in rawConfig.configPaths &&
      '`configPaths.prettier` was renamed to `configPaths.format`.',
  ].filter(Boolean);

  return messages.length ? messages.join('\n') : undefined;
};

export const findFormatError = (
  modulesConfig: IModulesConfig,
  options: IExecutorOptions,
  files?: string[],
  tools?: string[]
): string | undefined => {
  // The IDE/postinstall shortcut must not fail on a config problem a real run reports.
  if (options.warmup) {
    return undefined;
  }

  const renamedKeyError = findRenamedKeyError(modulesConfig);

  if (renamedKeyError) {
    return renamedKeyError;
  }

  // The user's own file, since the merged modules default the engine. The wizard's run has none.
  const engine = (modulesConfig.rawConfig ?? modulesConfig.modules).format?.engine;

  if (engine === undefined) {
    return selectTool('format', modulesConfig, options, files, tools) === 'run'
      ? 'Missing `format.engine` in qoq.config. Run `qoq --init` to pick a formatter, or pass --skip-format.'
      : undefined;
  }

  if (!Object.hasOwn(FORMAT_ENGINES, engine)) {
    return `Invalid \`format.engine\`: ${JSON.stringify(engine)}. Allowed values: ${Object.keys(FORMAT_ENGINES).join(', ')}.`;
  }

  return undefined;
};
