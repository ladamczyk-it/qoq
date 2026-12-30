import { existsSync, readFileSync } from 'fs';

import { GITIGNORE_FILE_PATH, QOQ_DIR } from '../../helpers/constants.ts';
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

const buildOverrideExpr = (entry: IModuleLintConfig, bases: Map<string, string>): string => {
  const { template, files, ignores, rules, ...rest } = entry;
  const base = template && bases.get(template);
  const resolvedFiles = files && files.length > 0 ? files : ['**/*.{js,jsx,ts,tsx,mjs,cjs}'];
  const parts: string[] = [`files: ${JSON.stringify(resolvedFiles)}`];

  if (ignores && ignores.length > 0) {
    parts.push(`excludeFiles: ${JSON.stringify(ignores)}`);
  }

  if (base) {
    parts.push(
      `env: ${base}.env`,
      rules ? `rules: { ...${base}.rules, ...${JSON.stringify(rules)} }` : `rules: ${base}.rules`
    );
  } else if (rules) {
    parts.push(`rules: ${JSON.stringify(rules)}`);
  }

  Object.entries(rest).forEach(([key, value]) => {
    parts.push(`${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  });

  return `{ ${parts.join(', ')} }`;
};

/**
 * Generates the source text for `bin/oxlint.config.{mjs,cjs}` from `modules.lint.configs`:
 * one override per entry, from its template's already merged `configs.base`.
 *
 * Oxlint's `overrides` accept neither `options` nor `settings` (both are root-only in
 * oxlint@1.100.0), so those of every template are hoisted onto the root config object.
 */
export const buildOxlintConfigSource = (modulesConfig: IModulesConfig): string => {
  const { configType, modules } = modulesConfig;
  const entries: IModuleLintConfig[] = modules.lint?.configs ?? [];
  const knownTemplates = new Set<string>(Object.values(EModulesOxlint));

  const imports: Record<string, string> = {};
  const bases = new Map<string, string>();

  entries.forEach(({ template }) => {
    if (!template || !knownTemplates.has(template) || bases.has(template)) {
      return;
    }

    const alias = `configs${bases.size}`;
    bases.set(template, `${alias}.base`);
    imports[buildImportKey(configType, 'configs', alias)] = `@ladamczyk/${template}`;
  });

  const rootOptions = {
    denyWarnings: true,
    reportUnusedDisableDirectives: 'warn',
    respectEslintDisableDirectives: true,
  };

  const overrideExprs = entries.map((entry) => buildOverrideExpr(entry, bases));

  // Hoist `plugins` to root alongside `jsPlugins`: in oxlint 1.100.0, an override can
  // only disable rules for plugins visible in its `plugins` list. With `categories: off`,
  // hoisting plugins never enables extra rules on non-matching files.
  const parts = [
    `categories: { correctness: 'off' }`,
    `plugins: [...new Set(bases.flatMap((base) => base.plugins))]`,
    `jsPlugins: [...new Set(bases.flatMap((base) => base.jsPlugins))]`,
    `ignorePatterns: ${JSON.stringify([...readGitignorePatterns(), QOQ_DIR])}`,
    `options: Object.assign({}, ...bases.map((base) => base.options), ${JSON.stringify(rootOptions)})`,
    `settings: Object.assign({}, ...bases.map((base) => base.settings))`,
    `overrides: [${overrideExprs.join(', ')}]`,
  ];

  // formatCode() joins each `content` entry with `;`, so keep each statement in one entry.
  const content = [
    `const bases = [${[...bases.values()].join(', ')}]`,
    `const config = { ${parts.join(', ')} }`,
  ];

  return formatCode(configType, imports, content, 'config');
};
