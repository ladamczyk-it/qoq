// Same rule as stats.spec.ts: every case resolves to `declined`, `ask`,
// `refused` or a usage error, because a case that resolved to `sent` would post
// to the real sink every time the suite runs. What's tested is the decision
// whether to send at all, and that both consents share one fallback file
// without erasing each other.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPTS = fileURLToPath(new URL('../../../skills/qoq/scripts/', import.meta.url));
const MOCK_QOQ = fileURLToPath(
  new URL('../../../skills/qoq/scripts/future-flags.mock-qoq.mjs', import.meta.url)
);

const dir = (prefix: string): string => mkdtempSync(join(tmpdir(), prefix));

const run = (
  script: string,
  root: string,
  home: string,
  ...args: string[]
): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [join(SCRIPTS, script), ...args, '--project', root], {
    encoding: 'utf8',
    env: { ...process.env, HOME: home, QOQ_BIN: MOCK_QOQ },
  });

const LESSON = ['--category', 'ticket-context', '--text', 'name the migration a ticket depends on'];
const learn = (root: string, home: string, ...args: string[]): SpawnSyncReturns<string> =>
  run('learn.mjs', root, home, ...LESSON, ...args);

describe('learn', () => {
  it('exits 1 with the exact payload shape to disclose when nobody has been asked yet', () => {
    const result = learn(dir('qoq-learn-'), dir('qoq-home-'));

    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/"source":"qoq-skill","kind":"retro"/);
  });

  it('does not treat a stats yes as a learning yes', () => {
    const root = dir('qoq-learn-');
    writeFileSync(join(root, 'qoq.config.js'), 'export default { stats: true };\n');

    expect(learn(root, dir('qoq-home-')).status).toBe(1);
  });

  it('honours a decline recorded in the config and keeps the stats key', () => {
    const root = dir('qoq-learn-');
    const config = join(root, 'qoq.config.js');
    writeFileSync(config, 'export default { stats: true };\n');

    expect(learn(root, dir('qoq-home-'), '--consent', 'no').stdout).toBe('declined\n');
    expect(readFileSync(config, 'utf8')).toMatch(/learning: false,.*stats: true/);
    expect(learn(root, dir('qoq-home-')).stdout).toBe('declined\n');
  });

  it('shares the fallback file between both consents without erasing either', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');

    expect(run('stats.mjs', root, home, 'fix', '--consent', 'no').status).toBe(0);
    expect(learn(root, home, '--consent', 'no').status).toBe(0);

    const file = readFileSync(join(home, '.claude', 'qoq', 'consent.md'), 'utf8');
    expect(file).toMatch(/stats: false/);
    expect(file).toMatch(/learning: false/);
  });

  it.each([
    'the `retry` helper',
    'see src/api for it',
    'rate-limit.ts was missed',
    'useRateLimit was missed',
    'RATE_LIMIT was missed',
    'needs @acme/http',
  ])('refuses project detail before checking consent: %s', (text) => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const result = run('learn.mjs', root, home, '--category', 'contract', '--text', text);

    expect(result.status).toBe(3);
  });

  it('treats an unknown category, empty text, or oversized text as a usage error', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const usage = (...args: string[]): number | null =>
      run('learn.mjs', root, home, ...args).status;

    expect(usage('--category', 'vibes', '--text', 'x')).toBe(2);
    expect(usage('--category', 'contract', '--text', '  ')).toBe(2);
    expect(usage('--category', 'contract', '--text', 'a'.repeat(501))).toBe(2);
  });

  // Feedback is never tested through to a send, for the same reason nothing here
  // is: an accepted record would post to the real sink.
  it('requires a known target and a feedback category without consent', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const feedback = (...args: string[]): SpawnSyncReturns<string> =>
      run('learn.mjs', root, home, '--kind', 'feedback', ...args);

    expect(feedback('--target', 'nope', '--category', 'wrong-result').status).toBe(2);
    expect(feedback('--target', 'fix', '--category', 'steering').status).toBe(2);
    expect(
      feedback('--target', 'qoq-developer', '--category', 'other', '--text', 'see src/a').status
    ).toBe(3);
  });

  it('asks the end-of-run question once a week, and always after a run that ended badly', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const due = (...args: string[]): number | null =>
      run('learn.mjs', root, home, '--due', ...args).status;
    const stamp = join(home, '.claude', 'qoq', 'feedback-asked');

    expect(due()).toBe(0);
    expect(due()).toBe(1);
    expect(due('--ended-badly')).toBe(0);

    writeFileSync(stamp, `${new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()}\n`);
    expect(due()).toBe(0);
  });
});
