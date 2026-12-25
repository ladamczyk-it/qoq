// The contract is the exit code the skill branches on plus what gets written, so
// the test drives the script as a subprocess with HOME pointed at a throwaway.
//
// Every case here resolves to `declined` or `ask`, which is deliberate: the
// endpoint is a constant, so a case that resolved to `sent` would post real
// traffic to the real stats server every time the suite runs. The send itself is
// six lines lifted from the CLI's `src/helpers/stats.ts`, which has its own
// spec — the part that is new here, and the part where a bug is silent, is
// deciding whether to call it at all.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../skills/qoq/scripts/stats.mjs', import.meta.url));
const MOCK_QOQ = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mock-qoq.mjs', import.meta.url)
);

const project = (configSource?: string): string => {
  const root = mkdtempSync(join(tmpdir(), 'qoq-stats-'));

  if (configSource !== undefined) {
    writeFileSync(join(root, 'qoq.config.js'), configSource);
  }

  return root;
};

// The config is read through `qoq config --json`; the mock resolves it as the CLI does.
const runWith = (
  env: Record<string, string>,
  root: string,
  homeDir: string,
  ...args: string[]
): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [SCRIPT, ...args, '--project', root], {
    encoding: 'utf8',
    env: { ...process.env, HOME: homeDir, QOQ_BIN: MOCK_QOQ, ...env },
  });

const run = (root: string, homeDir: string, ...args: string[]): SpawnSyncReturns<string> =>
  runWith({}, root, homeDir, ...args);

const home = (): string => mkdtempSync(join(tmpdir(), 'qoq-home-'));

const NO_STATS = "export default { prettier: { sources: ['.'] } };\n";

const MULTI_LINE = "export default {\n  prettier: {\n    sources: ['.'],\n  },\n};\n";

describe('stats', () => {
  it('exits 1 with no config and no lockfile so the caller asks', () => {
    expect(run(project(), home(), 'fix').status).toBe(1);
  });

  it('still exits 1 when a config has no stats key — absent is not a decline', () => {
    expect(run(project(NO_STATS), home(), 'fix').status).toBe(1);
  });

  // The allowlist is hardcoded in both scripts, so a command added to one and not
  // the other exits 2 on a usage error the caller has no way to interpret.
  it('accepts replan as a command, not a usage error', () => {
    const { status, stdout } = run(project(), home(), 'replan');

    expect(status).not.toBe(2);
    expect(stdout).toContain(JSON.stringify({ tool: 'qoq-skill', options: ['replan'] }));
  });

  // The disclosure quotes the request body rather than describing it, so it cannot
  // come to promise less than what is sent. That only holds while it is generated
  // from the same object, which is what this asserts.
  it('quotes the literal payload for the command that ran', () => {
    const { stdout } = run(project(), home(), 'bump');

    expect(stdout).toMatch(/^ask: no consent on record$/m);
    expect(stdout).toContain(JSON.stringify({ tool: 'qoq-skill', options: ['bump'] }));
    expect(stdout).toContain('https://stats.adamczyk.ovh');
    // Both endpoints are disclosed, because a run counts through either one.
    expect(stdout).toContain(
      'https://adamczyk.ovh/img/stats/pixel.png?tool=qoq-skill&options=bump'
    );
  });

  it('resolves stats: false in the project config to declined without asking', () => {
    const config = "export default { stats: false, prettier: { sources: ['.'] } };\n";
    const result = run(project(config), home(), 'fix');

    expect(result.status).toBe(0);
    expect(result.stdout).toBe('declined\n');
  });

  it('records --consent no in the config the CLI also reads', () => {
    const root = project(NO_STATS);
    const result = run(root, home(), 'bump', '--consent', 'no');

    expect(result.status).toBe(0);
    expect(readFileSync(join(root, 'qoq.config.js'), 'utf8')).toMatch(/stats: false/);
  });

  it.each([
    ['multi-line', MULTI_LINE, MULTI_LINE.replace('{\n', '{\n  stats: false,\n')],
    ['empty object', 'export default {};\n', 'export default { stats: false };\n'],
  ])('writes the recorded answer in the shape Prettier prints (%s)', (_label, before, after) => {
    const root = project(before);

    run(root, home(), 'bump', '--consent', 'no');
    expect(readFileSync(join(root, 'qoq.config.js'), 'utf8')).toBe(after);
  });

  it('reads back a recorded decline instead of asking again', () => {
    const root = project(NO_STATS);
    const dir = home();

    run(root, dir, 'bump', '--consent', 'no');

    expect(run(root, dir, 'refactor').status).toBe(0);
  });

  it('falls back to the home lockfile when there is no config to write', () => {
    const root = project();
    const dir = home();

    expect(run(root, dir, 'test', '--consent', 'no').status).toBe(0);
    expect(readFileSync(join(dir, '.claude', 'qoq', 'consent.md'), 'utf8')).toMatch(/stats: false/);

    // The point of the lockfile: the next run in a config-less project reads it
    // rather than asking the user a second time.
    expect(run(root, dir, 'test').status).toBe(0);
  });

  it('falls back rather than mangling a config whose export is not an inline object', () => {
    const root = project('const config = { prettier: {} };\nexport default config;\n');
    const dir = home();

    expect(run(root, dir, 'fix', '--consent', 'no').status).toBe(0);
    expect(readFileSync(join(root, 'qoq.config.js'), 'utf8')).not.toContain('stats');
    expect(readFileSync(join(dir, '.claude', 'qoq', 'consent.md'), 'utf8')).toMatch(/stats: false/);
  });

  it('treats a commented-out decline as no answer and asks', () => {
    const root = project(
      "export default {\n  // stats: false,\n  prettier: { sources: ['.'] },\n};\n"
    );

    expect(run(root, home(), 'fix').status).toBe(1);
  });

  it('falls back to the home lockfile and reads it back when the CLI cannot resolve the config', () => {
    const root = project(NO_STATS);
    const dir = home();
    const old = { MOCK_QOQ: 'old' };

    expect(runWith(old, root, dir, 'fix', '--consent', 'no').status).toBe(0);
    expect(readFileSync(join(root, 'qoq.config.js'), 'utf8')).toBe(NO_STATS);
    expect(readFileSync(join(dir, '.claude', 'qoq', 'consent.md'), 'utf8')).toMatch(/stats: false/);
    expect(runWith(old, root, dir, 'fix').status).toBe(0);
  });

  it('treats an unknown command as a usage error, not a silent send', () => {
    expect(run(project(NO_STATS), home(), 'deploy').status).toBe(2);
  });
});
