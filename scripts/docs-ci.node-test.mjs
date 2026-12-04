// node --test scripts/docs-ci.node-test.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const git = (cwd, ...args) => spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });

test('the old single-file .woodpecker.yml stays gone', () => {
  assert.equal(existsSync(join(ROOT, '.woodpecker.yml')), false);
});

test('update-docs.sh refuses the tokens each phase must not hold', () => {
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
  const refused = {
    install: ['GITHUB_TOKEN'],
    freeze: ['VERDACCIO_CI_TOKEN', 'GITHUB_TOKEN'],
    generate: ['VERDACCIO_CI_TOKEN', 'GITHUB_TOKEN'],
  };
  const required = { install: 'VERDACCIO_CI_TOKEN' };
  for (const [phase, names] of Object.entries(refused)) {
    for (const name of names) {
      const env = { PATH: process.env.PATH, CI_COMMIT_TAG: 'v7.3.1', [name]: 'x' };
      if (required[phase]) env[required[phase]] = 'x';
      const run = spawnSync('bash', [join(ROOT, 'scripts/update-docs.sh'), phase], {
        cwd,
        env,
        encoding: 'utf8',
      });
      assert.notEqual(run.status, 0, `${phase} with ${name}`);
      assert.match(run.stderr, new RegExp(`${name} must not be set in the ${phase} phase`));
    }
  }
});

test('publish-docs.sh refuses to run without GITHUB_TOKEN', () => {
  const env = { PATH: process.env.PATH, CI_COMMIT_TAG: 'v7.3.1' };
  const run = spawnSync('bash', [join(ROOT, 'scripts/publish-docs.sh'), tmpdir()], {
    env,
    encoding: 'utf8',
  });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /GITHUB_TOKEN is required to publish the docs/);
});
