import { existsSync, readFileSync } from 'fs';

import { GITIGNORE_FILE_PATH } from '../../helpers/constants.ts';
import { formatCode } from '../../helpers/formatCode.ts';
import { EConfigType } from '../../helpers/types.ts';
import { IModulesConfig } from '../types.ts';

import { EModulesOxlint, IModuleLintConfig } from './types.ts';

const readGitignorePatterns = (gitignorePath: string = GITIGNORE_FILE_PATH): string[] => {
  if (!existsSync(gitignorePath)) {
    return [];
  }

  return readFileSync(gitignorePath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
};

const buildImportKey = (configType: EConfigType, exported: string, alias: string): string =>
  configType === EConfigType.ESM ? `{ ${exported} as ${alias} }` : `{ ${exported}: ${alias} }`;

/**
 * Generates the source text for `bin/oxlint.config.{mjs,cjs}` from `modules.lint.configs`.
 *
 * Oxlint's `overrides` do not accept `options` or `settings` (both are root-only in
 * oxlint@1.98.0), so the generated module hoists `options` (including `typeAware` when
 * `qoq-oxlint-ts` is selected) and `settings` (`react`, and `vitest.typecheck` when TS
 * + Vitest are both selected) onto the root config object.
 */
export const buildOxlintConfigSource = (modulesConfig: IModulesConfig): string => {
  const { configType, modules } = modulesConfig;
  const lintConfigs: IModuleLintConfig[] = modules.lint?.configs ?? [];
  const knownOxlintTemplates = new Set<string>(Object.values(EModulesOxlint));

  const imports: Record<string, string> = {};
  const templateAliases = new Map<string, string>();
  const usedTemplates = new Set<string>();

  lintConfigs.forEach(({ template }) => {
    if (!template || !knownOxlintTemplates.has(template)) {
      return;
    }

    usedTemplates.add(template);

    if (!templateAliases.has(template)) {
      const alias = `layer${templateAliases.size}`;
      templateAliases.set(template, alias);
      imports[buildImportKey(configType, 'layer', alias)] = `@ladamczyk/${template}`;
    }
  });

  const hasTs = usedTemplates.has(EModulesOxlint.OXLINT_TS);
  const hasVitest = usedTemplates.has(EModulesOxlint.OXLINT_VITEST);

  const ignorePatterns = readGitignorePatterns();

  const rootOptions: Record<string, unknown> = {
    denyWarnings: true,
    reportUnusedDisableDirectives: 'warn',
    respectEslintDisableDirectives: true,
    ...(hasTs ? { typeAware: true, typeCheck: false } : {}),
  };

  const rootSettings: Record<string, unknown> = {
    ...(hasTs && hasVitest ? { vitest: { typecheck: true } } : {}),
  };

  const overrideExprs = lintConfigs.map((entry) => {
    const { template, files, ignores, rules, ...rest } = entry;
    const alias = template ? templateAliases.get(template) : undefined;
    const resolvedFiles = files && files.length > 0 ? files : ['**/*.{js,jsx,ts,tsx,mjs,cjs}'];
    const excludeFiles = ignores && ignores.length > 0 ? ignores : undefined;

    const parts: string[] = [`files: ${JSON.stringify(resolvedFiles)}`];

    if (excludeFiles) {
      parts.push(`excludeFiles: ${JSON.stringify(excludeFiles)}`);
    }

    if (alias) {
      parts.push(`...(${alias}.plugins ? { plugins: ${alias}.plugins } : {})`);
      parts.push(`...(${alias}.env ? { env: ${alias}.env } : {})`);
      parts.push(
        rules
          ? `rules: { ...${alias}.rules, ...${JSON.stringify(rules)} }`
          : `rules: ${alias}.rules`
      );
    } else if (rules) {
      parts.push(`rules: ${JSON.stringify(rules)}`);
    }

    Object.entries(rest).forEach(([key, value]) => {
      parts.push(`${JSON.stringify(key)}: ${JSON.stringify(value)}`);
    });

    return `{ ${parts.join(', ')} }`;
  });

  const jsPluginsSpread = [...templateAliases.values()]
    .map((alias) => `...(${alias}.jsPlugins ?? [])`)
    .join(', ');
  const rootJsPluginsExpr = templateAliases.size > 0 ? `[...new Set([${jsPluginsSpread}])]` : '[]';

  const content = [
    `const config = {`,
    `  categories: { correctness: 'off' },`,
    `  plugins: [],`,
    `  jsPlugins: ${rootJsPluginsExpr},`,
    `  ignorePatterns: ${JSON.stringify(ignorePatterns)},`,
    `  options: ${JSON.stringify(rootOptions)},`,
    ...(Object.keys(rootSettings).length > 0
      ? [`  settings: ${JSON.stringify(rootSettings)},`]
      : []),
    `  overrides: [${overrideExprs.join(', ')}],`,
    `};`,
  ];

  return formatCode(configType, imports, content, 'config');
};
