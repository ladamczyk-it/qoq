import { existsSync, readFileSync } from 'fs';
import { basename, dirname, extname, join, resolve, relative } from 'path';

import { cosmiconfig } from 'cosmiconfig';
import ignore, { type Ignore } from 'ignore';
import micromatch from 'micromatch';

import { toPosix } from '../../helpers/paths.ts';

import type { FormatConfig, OxfmtConfig, OxfmtOverrideConfig } from 'oxfmt';

// Verified against oxfmt 0.85.0 CLI and format() API.
const SUPPORTED_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
  '.jsonc',
  '.json5',
  '.jsonld',
  '.css',
  '.scss',
  '.less',
  '.pcss',
  '.postcss',
  '.html',
  '.htm',
  '.vue',
  '.svelte',
  '.astro',
  '.graphql',
  '.gql',
  '.yaml',
  '.yml',
  '.md',
  '.markdown',
  '.mdx',
  '.mkd',
  '.mdown',
  '.toml',
  '.hbs',
  '.handlebars',
  '.mjml',
]);

const SUPPORTED_FILENAMES = new Set(['.babelrc', '.prettierrc']);

export interface ILoadedOxfmtConfig {
  configDir: string;
  baseOptions: FormatConfig;
  ignorePatterns: string[];
  overrides: OxfmtOverrideConfig[];
}

export const isSupportedOxfmtFile = (file: string): boolean => {
  const name = basename(file);

  return SUPPORTED_FILENAMES.has(name) || SUPPORTED_EXTENSIONS.has(extname(name).toLowerCase());
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const deepMerge = (
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> => {
  const merged: Record<string, unknown> = { ...target };

  for (const [key, value] of Object.entries(source)) {
    merged[key] =
      isPlainObject(value) && isPlainObject(merged[key]) ? deepMerge(merged[key], value) : value;
  }

  return merged;
};

const loadError = (configPath: string, message: string): Error =>
  new Error(`Failed to load configuration file.\n${configPath}\n${message}`);

const CONFIG_ONLY_KEYS = new Set(['ignorePatterns', 'overrides', 'associations']);

const loadJson = (_file: string, content: string): unknown => JSON.parse(content) as unknown;

export const loadOxfmtConfig = async (configPath: string): Promise<ILoadedOxfmtConfig> => {
  const explorer = cosmiconfig('oxfmt', {
    cache: false,
    loaders: Object.fromEntries([['.json', loadJson]]),
  });

  let loaded: unknown;

  try {
    const result = await explorer.load(configPath);
    loaded = result?.config;
  } catch (error) {
    throw loadError(configPath, error instanceof Error ? error.message : String(error));
  }

  if (!isPlainObject(loaded)) {
    throw loadError(
      configPath,
      'Ensure the file has a valid default export of a JSON-serializable configuration object.'
    );
  }

  const config = loaded as OxfmtConfig;

  if (Array.isArray(config.associations) && config.associations.length > 0) {
    throw new Error(
      "Failed to parse configuration.\n`associations` is not supported by oxfmt's format() API."
    );
  }

  const ignorePatterns = config.ignorePatterns ?? [];

  for (const pattern of ignorePatterns) {
    if (pattern.split('/').includes('..')) {
      throw new Error(
        `Failed to parse configuration.\nInvalid pattern \`${pattern}\` in \`ignorePatterns\`: \`..\` is not supported.`
      );
    }
  }

  const baseOptions: FormatConfig = Object.fromEntries(
    Object.entries(config).filter(([key]) => !CONFIG_ONLY_KEYS.has(key))
  );

  return {
    configDir: dirname(configPath),
    baseOptions,
    ignorePatterns,
    overrides: config.overrides ?? [],
  };
};

const matchesAny = (relPath: string, patterns: string[]): boolean =>
  patterns.some((pattern) =>
    micromatch.isMatch(relPath, pattern, {
      dot: true,
      matchBase: !pattern.includes('/'),
    })
  );

const resolveTailwindPaths = (options: FormatConfig, configDir: string): FormatConfig => {
  if (!isPlainObject(options.sortTailwindcss)) {
    return options;
  }

  const sortTailwindcss = { ...options.sortTailwindcss };

  for (const key of ['config', 'stylesheet'] as const) {
    const value = sortTailwindcss[key];

    if (typeof value === 'string') {
      sortTailwindcss[key] = resolve(configDir, value);
    }
  }

  return { ...options, sortTailwindcss };
};

export const resolveOxfmtOptions = (loaded: ILoadedOxfmtConfig, file: string): FormatConfig => {
  const relPath = toPosix(relative(loaded.configDir, resolve(file)));
  let resolved: Record<string, unknown> = structuredClone(loaded.baseOptions);

  for (const override of loaded.overrides) {
    if (!override.options || !matchesAny(relPath, override.files)) {
      continue;
    }

    if (override.excludeFiles?.length && matchesAny(relPath, override.excludeFiles)) {
      continue;
    }

    resolved = deepMerge(resolved, override.options);
  }

  return resolveTailwindPaths(resolved, loaded.configDir);
};

const readIgnoreFile = (filePath: string): Ignore | null =>
  existsSync(filePath) ? ignore().add(readFileSync(filePath, 'utf8')) : null;

const dirsFromRoot = (rootDir: string, fileDir: string): string[] => {
  const rel = toPosix(relative(rootDir, fileDir));

  if (rel.startsWith('..')) {
    return [];
  }

  const dirs = [rootDir];

  if (!rel) {
    return dirs;
  }

  let current = rootDir;

  for (const segment of rel.split('/')) {
    current = join(current, segment);
    dirs.push(current);
  }

  return dirs;
};

// Matches oxfmt CLI ignore rules: .gitignore applies from root down (nested files
// can `!` negate parent rules), .prettierignore applies from root only, and
// ignorePatterns applies relative to the config directory. Each source is independent.
export const createIgnoreFilter = (
  configDir: string,
  ignorePatterns: string[]
): ((file: string) => boolean) => {
  const cwd = process.cwd();
  const prettierIgnore = readIgnoreFile(join(cwd, '.prettierignore'));
  const configIgnore = ignorePatterns.length > 0 ? ignore().add(ignorePatterns) : null;
  const gitignoreCache = new Map<string, Ignore | null>();

  const getGitignore = (dir: string): Ignore | null => {
    if (!gitignoreCache.has(dir)) {
      gitignoreCache.set(dir, readIgnoreFile(join(dir, '.gitignore')));
    }

    return gitignoreCache.get(dir) ?? null;
  };

  const isIgnoredByGit = (absFile: string): boolean => {
    let ignored = false;

    for (const dir of dirsFromRoot(cwd, dirname(absFile))) {
      const matcher = getGitignore(dir);

      if (!matcher) {
        continue;
      }

      const rel = toPosix(relative(dir, absFile));

      if (!rel || rel.startsWith('..')) {
        continue;
      }

      const result = matcher.test(rel);

      if (result.ignored) {
        ignored = true;
      } else if (result.unignored) {
        ignored = false;
      }
    }

    return ignored;
  };

  return (file: string): boolean => {
    const absFile = resolve(file);
    const cwdRel = toPosix(relative(cwd, absFile));
    const configRel = toPosix(relative(configDir, absFile));

    if (prettierIgnore && cwdRel && !cwdRel.startsWith('..') && prettierIgnore.ignores(cwdRel)) {
      return true;
    }

    if (
      configIgnore &&
      configRel &&
      !configRel.startsWith('..') &&
      configIgnore.ignores(configRel)
    ) {
      return true;
    }

    return isIgnoredByGit(absFile);
  };
};
