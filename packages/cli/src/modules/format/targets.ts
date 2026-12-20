import { spawnSync } from 'child_process';
import { lstatSync } from 'fs';
import { relative, resolve } from 'path';

import { toPosix } from '../../helpers/paths.ts';

// Directories prettier's CLI always prunes during pattern expansion.
const IGNORED_DIRECTORIES = ['.git', '.sl', '.svn', '.hg', '.jj', 'node_modules'];

// Mirrors prettier's CLI pattern expansion: explicit files pass through, a
// directory expands to `<dir>/**/*`, and anything else is treated as a glob.
export const expandPatterns = async (patterns: string[]): Promise<string[]> => {
  const { default: fastGlob } = await import('fast-glob');

  const cwd = process.cwd();
  const files: string[] = [];
  const globs: string[] = [];

  for (const pattern of patterns) {
    const stat = statSafe(resolve(cwd, pattern));

    if (stat?.isFile()) {
      files.push(pattern);
    } else if (stat?.isDirectory()) {
      const prefixPath = relative(cwd, resolve(cwd, pattern)) || '.';
      globs.push(`${prefixPath}/**/*`);
    } else if (!pattern.startsWith('!')) {
      globs.push(pattern);
    }
  }

  const matched = globs.length
    ? await fastGlob(globs, {
        cwd,
        dot: true,
        onlyFiles: true,
        followSymbolicLinks: false,
        ignore: IGNORED_DIRECTORIES.map((directory) => `**/${directory}`),
      })
    : [];

  return [...new Set([...files, ...matched])].sort((a, b) => a.localeCompare(b));
};

// Existing files and directories pass through, for a tool that walks directories itself;
// other patterns are expanded.
export const resolvePaths = async (patterns: string[]): Promise<string[]> => {
  const paths: string[] = [];
  const globs: string[] = [];

  for (const pattern of patterns) {
    if (statSafe(resolve(pattern))) {
      paths.push(relative(process.cwd(), resolve(pattern)) || '.');
    } else {
      globs.push(pattern);
    }
  }

  return [...paths, ...(await expandPatterns(globs))];
};

// Staged files narrow `sources`, never widen it: a file a full check skips
// must not fail a commit, matching ESLint's `files` and Stylelint's glob.
export const narrowStaged = async (sources: string[], files: string[]): Promise<string[]> => {
  const scope = new Set((await expandPatterns(sources)).map(normalize));

  return files.filter((file) => scope.has(normalize(file)));
};

// oxfmt applies .gitignore only to the directories it walks, never to files it is named.
// `--no-index`, or a file already staged would not count as ignored.
export const dropGitIgnored = (files: string[]): string[] => {
  const { status, stdout } = spawnSync('git', ['check-ignore', '--no-index', '--stdin', '-z'], {
    input: files.join('\0'),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

  // 1 is nothing ignored, anything else no repository or no git: nothing to drop.
  if (status !== 0) {
    return files;
  }

  const ignored = new Set(stdout.split('\0'));

  return files.filter((file) => !ignored.has(file));
};

const normalize = (path: string): string => toPosix(relative(process.cwd(), resolve(path)));

const statSafe = (path: string): ReturnType<typeof lstatSync> | undefined => {
  try {
    return lstatSync(path);
  } catch {
    return undefined;
  }
};
