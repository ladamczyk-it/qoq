import { existsSync } from 'fs';

import { TerminateExecutorGracefully } from '../../helpers/exceptions/TerminateExecutorGracefully.ts';

// A staged list can name deleted files, which both linters refuse. No list means the whole cwd,
// so a list that empties out must skip, never widen.
export const lintTargets = (files: string[]): string[] => {
  if (files.length === 0) {
    return ['.'];
  }

  const existing = files.filter((file) => existsSync(file));

  if (existing.length === 0) {
    throw new TerminateExecutorGracefully('no matching files');
  }

  return existing;
};

// Every staged file was one the config doesn't lint.
export const assertLinted = (linted: number, isStaged: boolean): void => {
  if (isStaged && linted === 0) {
    throw new TerminateExecutorGracefully('no matching files');
  }
};
