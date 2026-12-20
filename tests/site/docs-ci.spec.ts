import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const git = (cwd: string, ...args: string[]) =>
  spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });

describe('docs-ci', () => {
  it('keeps the old single-file .woodpecker.yml gone', () => {
    expect(existsSync(join(ROOT, '.woodpecker.yml'))).toBe(false);
  });

  it.each([
    ['install', 'GITHUB_TOKEN', { VERDACCIO_CI_TOKEN: 'x' }],
    ['freeze', 'VERDACCIO_CI_TOKEN', {}],
    ['freeze', 'GITHUB_TOKEN', {}],
    ['generate', 'VERDACCIO_CI_TOKEN', {}],
    ['generate', 'GITHUB_TOKEN', {}],
  ] as const)('update-docs.sh refuses %s phase when %s is set', (phase, name, extra) => {
    const cwd = mkdtempSync(join(tmpdir(), 'docs-ci-'));
    mkdirSync(join(cwd, 'website/docs'), { recursive: true });
    writeFileSync(
      join(cwd, 'website/docs/index.mdx'),
      'Content is verified against **`@x/y` v0.0.0**\n'
    );
    // the freeze phase reads the stamp from HEAD
    git(cwd, 'init', '-q');
    git(cwd, 'add', '.');
    git(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'fixture');

    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH,
      CI_COMMIT_TAG: 'v7.3.1',
      ...extra,
      [name]: 'x',
    };
    const run = spawnSync('bash', [join(ROOT, 'scripts/update-docs.sh'), phase], {
      cwd,
      env,
      encoding: 'utf8',
    });

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(new RegExp(`${name} must not be set in the ${phase} phase`));
  });

  it('publish-docs.sh refuses to run without GITHUB_TOKEN', () => {
    const env: NodeJS.ProcessEnv = { PATH: process.env.PATH, CI_COMMIT_TAG: 'v7.3.1' };
    const run = spawnSync('bash', [join(ROOT, 'scripts/publish-docs.sh'), tmpdir()], {
      env,
      encoding: 'utf8',
    });

    expect(run.status).not.toBe(0);
    expect(run.stderr).toMatch(/GITHUB_TOKEN is required to publish the docs/);
  });
});
