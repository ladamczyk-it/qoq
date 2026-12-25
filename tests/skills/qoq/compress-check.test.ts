// The contract is the exit code plus the two lists, so the test drives the
// script as a subprocess the way `qoq compress` does, and reads stdout only to
// confirm *which* literal it named — a check that exits 1 for the wrong reason
// is worse than one that doesn't run.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/compress-check.mjs', import.meta.url)
);

const check = (original: string, compressed: string): { status: number | null; stdout: string } => {
  const root = mkdtempSync(join(tmpdir(), 'compress-check-'));
  const before = join(root, 'before.md');
  const after = join(root, 'after.md');
  writeFileSync(before, original);
  writeFileSync(after, compressed);
  const { status, stdout } = spawnSync(process.execPath, [SCRIPT, before, after], {
    encoding: 'utf8',
  });
  return { status, stdout };
};

describe('compress-check', () => {
  it('cutting prose while keeping every literal is clean', () => {
    const { status } = check(
      'It is worth noting that the build, which is important, runs `npm run build`.',
      'Build: `npm run build`.'
    );
    expect(status).toBe(0);
  });

  it('a dropped command fails and is named', () => {
    const { status, stdout } = check(
      'Run `npm run build` and then `npm test`.',
      'Run `npm run build`.'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/dropped\s+npm test/);
  });

  it('a command inside a fence survives as a whole line, not tokens', () => {
    const { status, stdout } = check(
      '```bash\nnode scripts/summarize.mjs <report dir>\n```\n',
      'Summarize the reports.\n'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/dropped\s+node scripts\/summarize\.mjs <report dir>/);
  });

  it('a comment inside a fence is prose, not a literal', () => {
    const { status } = check(
      '```bash\n# Install dependencies\nnpm install\n```\n',
      '`npm install`\n'
    );
    expect(status).toBe(0);
  });

  it('a fenced command survives being rewritten inline without its comment', () => {
    const { status } = check(
      '```bash\nnpm run qoq:check   # full check\n```\n',
      '| `npm run qoq:check` | full check |\n'
    );
    expect(status).toBe(0);
  });

  it('a URL in a fence keeps its slashes — only whitespace starts a comment', () => {
    const { status, stdout } = check('```\ncurl https://x.dev/a\n```\n', 'no curl here\n');
    expect(status).toBe(1);
    expect(stdout).toMatch(/dropped\s+curl https:\/\/x\.dev\/a/);
  });

  it('a bare path nobody backticked still counts', () => {
    const { status, stdout } = check('Tests live in packages/cli/src.', 'Tests live in the CLI.');
    expect(status).toBe(1);
    expect(stdout).toMatch(/dropped\s+packages\/cli\/src/);
  });

  it('a path that appears twice and survives once is not a drop', () => {
    const { status } = check(
      'See `AGENTS.md`. As mentioned, `AGENTS.md` has the flags.',
      '`AGENTS.md` has the flags.'
    );
    expect(status).toBe(0);
  });

  it('an invented filename fails — compression never creates a path', () => {
    const { status, stdout } = check(
      'Config lives in `qoq.config.js`.',
      'Config: `qoq.config.ts`.'
    );
    expect(status).toBe(1);
    expect(stdout).toMatch(/invented\s+qoq\.config\.ts/);
  });

  it('prose abbreviations are not mistaken for filenames', () => {
    const { status } = check(
      'Prefer tables over prose, e.g. this one, vs. a paragraph.',
      'Prefer tables.'
    );
    expect(status).toBe(0);
  });

  it('the word delta is reported even on a clean run', () => {
    const { stdout } = check('one two three four', 'one two');
    expect(stdout).toMatch(/4 → 2 words \(-50%\)/);
  });

  it('a missing second argument is a usage error, not a verdict', () => {
    const root = mkdtempSync(join(tmpdir(), 'compress-check-'));
    const only = join(root, 'only.md');
    writeFileSync(only, 'x');
    expect(spawnSync(process.execPath, [SCRIPT, only]).status).toBe(2);
  });
});
