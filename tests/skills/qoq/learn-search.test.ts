// `learn.mjs search` and `star`. As in `learn-issues.test.ts`, `gh` is a logging
// fake or absent and HOME is a throwaway, so no case can reach real GitHub.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPTS = '../../../skills/qoq/scripts';
const ISSUES = '[{"number":41,"title":"a lost fence","state":"CLOSED"}]';

// Answers `auth` with GH_AUTH and every other call with GH_EXIT and ISSUES.
const STUB = `#!${process.execPath}
const argv = process.argv.slice(2);
require('node:fs').appendFileSync(process.env.GH_LOG, JSON.stringify(argv) + '\\n');
const code = Number((argv[0] === 'auth' ? process.env.GH_AUTH : process.env.GH_EXIT) ?? 0);
if (code) process.stderr.write('HTTP 502: bad gateway\\nmore detail\\n');
else if (process.env.GH_LARGE && argv[0] !== 'auth') process.stdout.write('x'.repeat(Number(process.env.GH_LARGE)));
else if (argv[0] !== 'auth') process.stdout.write(${JSON.stringify(`${ISSUES}\n`)});
process.exitCode = code;
`;

let sandbox: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'learn-search-'));
  writeFileSync(join(sandbox, 'gh'), STUB, { mode: 0o755 });
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

const learn = (args: string[], env: Record<string, string> = {}, path = sandbox) =>
  spawnSync(
    process.execPath,
    [fileURLToPath(new URL(`${SCRIPTS}/learn.mjs`, import.meta.url)), ...args],
    {
      cwd: sandbox,
      encoding: 'utf8',
      maxBuffer: 8_000_000,
      env: {
        HOME: sandbox,
        PATH: `${path}:${dirname(process.execPath)}`,
        QOQ_BIN: fileURLToPath(new URL(`${SCRIPTS}/future-flags.mock-qoq.mjs`, import.meta.url)),
        GH_LOG: join(sandbox, 'gh.log'),
        ...env,
      },
    }
  );

const sent = (): string[][] =>
  existsSync(join(sandbox, 'gh.log'))
    ? readFileSync(join(sandbox, 'gh.log'), 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as string[])
    : [];

const requests = (): string[][] => sent().filter(([command]) => command !== 'auth');

const NO_GH = '/nowhere';

describe('learn search', () => {
  it('lists open and closed issues of the qoq repo and prints what gh answers', () => {
    const marker = join(sandbox, 'marker');
    const query = 'a "lost" fence $(touch marker)';

    const result = learn(['search', '--query', query]);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${ISSUES}\n`);
    expect(requests()).toStrictEqual([
      [
        'issue',
        'list',
        '--repo',
        'ladamczyk-it/qoq',
        '--state',
        'all',
        '--search',
        query,
        '--limit',
        '20',
        '--json',
        'number,title,state,url,labels,body,closedAt',
      ],
    ]);
    expect(existsSync(marker)).toBe(false);
  });

  it.each([[[]], [['--kind', 'learning']]])(
    'declines a learning search after a recorded no, with flags %j',
    (flags) => {
      const optedOut = join(sandbox, 'opted-out');
      mkdirSync(optedOut);
      writeFileSync(join(optedOut, 'qoq.config.js'), 'export default { learning: false };\n');

      const result = learn(['search', '--project', optedOut, '--query', 'fence', ...flags]);

      expect(result.status).toBe(0);
      expect(result.stdout).toBe('declined\n');
      expect(sent()).toStrictEqual([]);
    }
  );

  it('still searches for feedback after a recorded no', () => {
    writeFileSync(join(sandbox, 'qoq.config.js'), 'export default { learning: false };\n');

    const result = learn(['search', '--kind', 'feedback', '--query', 'fence']);

    expect(result.stdout).toBe(`${ISSUES}\n`);
    expect(requests()).toHaveLength(1);
  });

  it.each<[string, Record<string, string>, string | undefined]>([
    ['gh is missing', {}, NO_GH],
    ['gh is not logged in', { GH_AUTH: '1' }, undefined],
  ])('prints no-gh when %s', (_, env, path) => {
    // The node directory stays on PATH, so a `gh` beside it would be found.
    expect(existsSync(join(dirname(process.execPath), 'gh'))).toBe(false);
    expect(existsSync(NO_GH)).toBe(false);

    const result = learn(['search', '--query', 'fence'], env, path);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('no-gh\n');
    expect(requests()).toStrictEqual([]);
  });

  it.each(['learning', 'feedback'])(
    'refuses a %s query that holds project detail, without calling gh',
    (kind) => {
      const result = learn(['search', '--kind', kind, '--query', 'useRateLimit in src/api']);

      expect(result.status).toBe(3);
      expect(sent()).toStrictEqual([]);
    }
  );

  it('prints a result larger than 1 MB whole', () => {
    const result = learn(['search', '--query', 'fence'], { GH_LARGE: '3000000' });

    expect(result.stdout).toHaveLength(3_000_000);
  });

  it('says why a failing list is unavailable', () => {
    const result = learn(['search', '--query', 'fence'], { GH_EXIT: '1' });

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('unavailable: HTTP 502: bad gateway\n');
  });

  it.each([[[]], [['--query']], [['--query', '  ']], [['--kind', 'retro', '--query', 'fence']]])(
    'refuses the flags %j without calling gh',
    (flags) => {
      writeFileSync(join(sandbox, 'qoq.config.js'), 'export default { learning: false };\n');

      expect(learn(['search', ...flags]).status).toBe(2);
      expect(sent()).toStrictEqual([]);
    }
  );
});

const REPO_URL = 'https://github.com/ladamczyk-it/qoq';

describe('learn star', () => {
  it.each<[string, Record<string, string>, string | undefined, string[][]]>([
    ['starred', {}, undefined, [['api', 'user/starred/ladamczyk-it/qoq']]],
    ['not-starred', { GH_EXIT: '1' }, undefined, [['api', 'user/starred/ladamczyk-it/qoq']]],
    ['no-gh', {}, NO_GH, []],
    ['no-gh', { GH_AUTH: '1' }, undefined, []],
  ])('checks: %s with %j on PATH %s, sending no PUT', (answer, env, path, made) => {
    const result = learn(['star', '--check'], env, path);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`${answer}\n`);
    expect(requests()).toStrictEqual(made);
  });

  it('stars the repo', () => {
    const result = learn(['star']);

    expect(result.stdout).toBe(`starred ${REPO_URL}\n`);
    expect(requests()).toStrictEqual([['api', '-X', 'PUT', 'user/starred/ladamczyk-it/qoq']]);
  });

  it.each<[string, Record<string, string>, string | undefined]>([
    ['gh is missing', {}, NO_GH],
    ['gh is not logged in', { GH_AUTH: '1' }, undefined],
    ['the call fails', { GH_EXIT: '1' }, undefined],
  ])('links the repo when %s', (_, env, path) => {
    const result = learn(['star'], env, path);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(`link ${REPO_URL}\n`);
  });
});
