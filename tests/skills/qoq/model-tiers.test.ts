// The contract is stdout plus what lands in the settings files, so the test
// drives the script as a subprocess with HOME and the project pointed at
// throwaways. The ANTHROPIC_DEFAULT_*_MODEL variables are stripped from the
// inherited environment: a developer who has one exported would otherwise see
// every "nothing mapped" case fail.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/model-tiers.mjs', import.meta.url)
);

type TScope = 'user' | 'project' | 'local';

interface ISandbox {
  home: string;
  project: string;
}

const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !/^ANTHROPIC_DEFAULT_\w+_MODEL$/.test(key) && key !== 'CLAUDE_CONFIG_DIR'
  )
);

const sandbox = (): ISandbox => ({
  home: mkdtempSync(join(tmpdir(), 'qoq-tiers-home-')),
  project: mkdtempSync(join(tmpdir(), 'qoq-tiers-')),
});

const settingsPath = ({ home, project }: ISandbox, scope: TScope): string =>
  ({
    user: join(home, '.claude', 'settings.json'),
    project: join(project, '.claude', 'settings.json'),
    local: join(project, '.claude', 'settings.local.json'),
  })[scope];

const write = (box: ISandbox, scope: TScope, settings: Record<string, unknown>): void => {
  const filePath = settingsPath(box, scope);
  mkdirSync(join(filePath, '..'), { recursive: true });
  writeFileSync(filePath, JSON.stringify(settings));
};

const read = (box: ISandbox, scope: TScope): unknown =>
  JSON.parse(readFileSync(settingsPath(box, scope), 'utf8'));

const run = ({ home, project }: ISandbox, ...args: string[]): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [SCRIPT, '--project', project, ...args], {
    encoding: 'utf8',
    env: { ...cleanEnv, HOME: home },
  });

describe('model-tiers', () => {
  it('prints nothing and creates no file when unconfigured', () => {
    const box = sandbox();
    const { status, stdout } = run(box);

    expect(status).toBe(0);
    expect(stdout).toBe('');
    expect(existsSync(settingsPath(box, 'user'))).toBe(false);
    expect(existsSync(settingsPath(box, 'project'))).toBe(false);
    expect(existsSync(settingsPath(box, 'local'))).toBe(false);
  });

  it('lets project settings override the global file for the same tier', () => {
    const box = sandbox();
    write(box, 'user', {
      env: {
        ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-opus-5-5',
        ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-opus-5-5',
      },
    });
    write(box, 'project', { env: { ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5' } });
    write(box, 'local', { env: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-4-5' } });

    expect(run(box).stdout).toBe('');
    expect(run(box, '--failed', 'haiku').stdout).toMatch(
      /claude-haiku-4-5, set as .* in local settings/
    );
    expect(run(box, '--failed', 'sonnet').stdout).toMatch(
      /claude-sonnet-5, set as .* in project settings/
    );
  });

  it('falls an unmapped tier through to the default alias', () => {
    const box = sandbox();
    write(box, 'user', { env: { ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-opus-5-5' } });

    const { stdout } = run(box);
    expect(stdout).toMatch(/^WARN: haiku/);
    expect(stdout).not.toMatch(/sonnet|^WARN: opus/m);
    expect(run(box, '--failed', 'sonnet').stdout).toMatch(/points at the default alias/);
  });

  it('names a failed tier and writes nothing until --set', () => {
    const box = sandbox();
    write(box, 'local', { permissions: { allow: ['Bash(npm test)'] }, env: { FOO: '1' } });
    const before = readFileSync(settingsPath(box, 'local'), 'utf8');

    const report = run(box, '--failed', 'sonnet');
    expect(report.status).toBe(0);
    expect(report.stdout).toMatch(/^tier `sonnet` did not resolve/);
    expect(report.stdout).toMatch(/confirmed both/);
    expect(report.stdout).toMatch(/never save the choice to memory/);
    run(box);
    expect(readFileSync(settingsPath(box, 'local'), 'utf8')).toBe(before);
    expect(existsSync(settingsPath(box, 'user'))).toBe(false);

    const set = run(box, '--set', 'sonnet=claude-sonnet-5', '--scope', 'local');
    expect(set.status).toBe(0);
    expect(read(box, 'local')).toStrictEqual({
      permissions: { allow: ['Bash(npm test)'] },
      env: { FOO: '1', ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5' },
    });
    expect(existsSync(settingsPath(box, 'project'))).toBe(false);
  });

  it('refuses the committed project file and a missing scope on --set', () => {
    const box = sandbox();

    expect(run(box, '--set', 'sonnet=claude-sonnet-5', '--scope', 'project').status).toBe(2);
    expect(run(box, '--set', 'sonnet=claude-sonnet-5').status).toBe(2);
    expect(existsSync(settingsPath(box, 'project'))).toBe(false);
  });

  it('never rewrites a settings file that is not JSON', () => {
    const box = sandbox();
    write(box, 'user', {});
    writeFileSync(settingsPath(box, 'user'), '{ broken');

    expect(run(box, '--set', 'haiku=claude-haiku-4-5', '--scope', 'user').status).toBe(2);
    expect(readFileSync(settingsPath(box, 'user'), 'utf8')).toBe('{ broken');
  });

  it('warns in one line when a cheaper tier is sent to a dearer family', () => {
    const box = sandbox();
    write(box, 'user', {
      env: {
        ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-opus-5-5',
        ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'arn:aws:bedrock:us-east-1:1:custom-model/abc',
      },
    });

    expect(run(box).stdout.trim().split('\n')).toStrictEqual([
      `WARN: haiku → claude-opus-5-5 (opus) costs more than the tier it replaces — set in user settings (${settingsPath(box, 'user')})`,
    ]);
  });

  it('prints the warning for a dearer mapping straight away on --set', () => {
    const { stdout } = run(sandbox(), '--set', 'sonnet=claude-opus-5-5', '--scope', 'local');

    expect(stdout).toMatch(/^mapped sonnet/);
    expect(stdout).toMatch(/^WARN: sonnet → claude-opus-5-5 \(opus\)/m);
  });
});
