// `learn.mjs` posts nothing outside `post`, which no case here calls. What's
// tested is what `prepare` accepts and refuses, the end-of-run throttle, and
// that both consents share one fallback file without erasing each other. Drafts
// go to the temporary project.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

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
    env: { ...process.env, HOME: home, TMPDIR: home, QOQ_BIN: MOCK_QOQ },
  });

const RULE = 'references/plan.md#files-come-from-a-search-not-from-memory';
const LESSON = [
  '--category',
  'ticket-context',
  '--incident',
  'the ticket ran before the migration it needed',
  '--text',
  'name the migration a ticket depends on',
  '--gate',
  'qoq-test-reviewer@agy',
  '--failure',
  'missing-context',
  '--attempts',
  '2',
  '--coverage',
  'missing',
];
const lessonWith = (changes: Record<string, string>): string[] => {
  const args = [...LESSON];

  for (const [name, value] of Object.entries(changes)) {
    const index = args.indexOf(`--${name}`);

    if (index === -1) {
      args.push(`--${name}`, value);
    } else {
      args[index + 1] = value;
    }
  }

  return args;
};
const prepare = (
  root: string,
  home: string,
  args: string[],
  kind = 'retro'
): SpawnSyncReturns<string> =>
  run('learn.mjs', root, home, 'prepare', '--kind', kind, '--title', 'A lesson', ...args);

describe('learn', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    { name: 'the old form', args: [...LESSON, '--title', 'A lesson'] },
    { name: '--consent yes', args: [...LESSON, '--consent', 'yes'] },
    { name: '--consent no', args: [...LESSON, '--consent', 'no'] },
    { name: '--category satisfied', args: lessonWith({ category: 'satisfied' }) },
    {
      name: '--kind feedback',
      args: ['--kind', 'feedback', '--target', 'fix', '--category', 'satisfied'],
    },
  ])('exits 2 on $name without a subcommand and records nothing', ({ args }) => {
    const home = dir('qoq-home-');
    const result = run('learn.mjs', dir('qoq-learn-'), home, ...args);

    expect(result.status).toBe(2);
    expect(existsSync(join(home, '.claude'))).toBe(false);
  });

  it.each([
    { kind: 'retro', args: lessonWith({ category: 'satisfied' }) },
    { kind: 'feedback', args: ['--target', 'fix', '--category', 'satisfied'] },
  ])('writes no $kind draft for the satisfied category', ({ kind, args }) => {
    const result = prepare(dir('qoq-learn-'), dir('qoq-home-'), args, kind);

    expect(result.status).toBe(2);
    expect(result.stdout).toBe('');
  });

  it.each([
    {},
    { coverage: 'ignored', rule: RULE },
    { coverage: 'broken', rule: 'scripts/check.mjs' },
    { gate: 'qoq fix', failure: 'convention' },
    { planned: '8.3.0', seen: '3' },
  ])('accepts a lesson with %o', (changes: Record<string, string>) => {
    const result = prepare(dir('qoq-learn-'), dir('qoq-home-'), lessonWith(changes));

    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^draft: /m);
  });

  it.each([
    { coverage: 'ignored' },
    { coverage: 'missing', rule: RULE },
    { coverage: 'ignored', rule: 'references/plan.md#a-heading-nobody-wrote' },
    { coverage: 'ignored', rule: 'references/plan.md' },
    { coverage: 'broken', rule: 'scripts/nope.mjs' },
    { coverage: 'broken', rule: 'scripts/../../../package.json' },
    { failure: 'test-quality' },
    { gate: 'reviewer' },
    { attempts: '0' },
    { planned: 'latest' },
    { incident: ' ' },
  ])('refuses a lesson with %o', (changes: Record<string, string>) => {
    const result = prepare(dir('qoq-learn-'), dir('qoq-home-'), lessonWith(changes));

    expect(result.status).toBe(2);
  });

  it('says which rule does not exist', () => {
    const rule = 'references/plan.md#a-heading-nobody-wrote';
    const result = prepare(
      dir('qoq-learn-'),
      dir('qoq-home-'),
      lessonWith({ coverage: 'ignored', rule })
    );

    expect(result.status).toBe(2);
    expect(result.stderr).toContain(`no such rule in this skill: ${rule}\n`);
  });

  it('refuses project detail in the incident as well as in the text', () => {
    const args = lessonWith({ incident: 'useRateLimit was missed' });

    expect(prepare(dir('qoq-learn-'), dir('qoq-home-'), args).status).toBe(3);
  });

  it('takes a problem in an experimental feature without a proposed change, under learning consent', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const unstable = (...args: string[]): SpawnSyncReturns<string> =>
      prepare(root, home, ['--category', 'malformed', ...args], 'unstable');
    const incident = ['--incident', 'the return had no closing fence'];

    expect(unstable('--feature', 'agy_review', ...incident, '--seen', '2').stdout).toMatch(
      /^draft: /m
    );
    expect(unstable('--feature', 'agy_review').status).toBe(2);
    expect(unstable('--feature', 'Agy Review', ...incident).status).toBe(2);
    expect(unstable('--feature', 'docs', '--incident', 'it broke src/a').status).toBe(3);

    writeFileSync(join(root, 'qoq.config.js'), 'export default { learning: false };\n');
    expect(unstable('--feature', 'docs', ...incident).stdout).toBe('declined\n');
  });

  it('prints the version a plan records as its author', () => {
    const result = run('learn.mjs', dir('qoq-learn-'), dir('qoq-home-'), '--version');

    const manifest = JSON.parse(
      readFileSync(join(SCRIPTS, '../../../.claude-plugin/marketplace.json'), 'utf8')
    ) as { metadata: { version: string } };

    expect(result.stdout).toMatch(/^(\d+\.\d+\.\d+|unknown)\n$/);
    expect(result.stdout).toBe(`${manifest.metadata.version}\n`);
  });

  it('does not treat a stats no as a learning no', () => {
    const root = dir('qoq-learn-');
    writeFileSync(join(root, 'qoq.config.js'), 'export default { stats: false };\n');

    expect(prepare(root, dir('qoq-home-'), LESSON).stdout).toMatch(/^draft: /m);
  });

  it('keeps a learning no in the fallback file when stats writes its answer there', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const consent = join(home, '.claude', 'qoq', 'consent.md');
    mkdirSync(join(home, '.claude', 'qoq'), { recursive: true });
    writeFileSync(consent, '---\nlearning: false\n---\n');

    expect(run('stats.mjs', root, home, 'fix', '--consent', 'no').status).toBe(0);

    const file = readFileSync(consent, 'utf8');
    expect(file).toMatch(/stats: false/);
    expect(file).toMatch(/learning: false/);
    expect(prepare(root, home, LESSON).stdout).toBe('declined\n');
  });

  it.each([
    'export default { learning: false };\n',
    'export default {\n  "learning": false,\n};\n',
  ])('reads a no from the config source when the CLI cannot resolve it: %j', (source) => {
    const root = dir('qoq-learn-');
    writeFileSync(join(root, 'qoq.config.js'), source);
    vi.stubEnv('MOCK_QOQ', 'fail');

    expect(prepare(root, dir('qoq-home-'), LESSON).stdout).toBe('declined\n');
  });

  it('declines stats too from the config source, over a yes in the fallback file', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    mkdirSync(join(home, '.claude', 'qoq'), { recursive: true });
    writeFileSync(join(home, '.claude', 'qoq', 'consent.md'), '---\nstats: true\n---\n');
    writeFileSync(join(root, 'qoq.config.js'), 'export default { stats: false };\n');
    vi.stubEnv('MOCK_QOQ', 'old');

    expect(run('stats.mjs', root, home, 'fix').stdout).toBe('declined\n');
  });

  it.each(['export default {\n  // learning: false\n};\n', 'export default { learning: true };\n'])(
    'takes no answer but a live no from an unresolved config: %j',
    (source) => {
      const root = dir('qoq-learn-');
      writeFileSync(join(root, 'qoq.config.js'), source);
      vi.stubEnv('MOCK_QOQ', 'fail');

      expect(prepare(root, dir('qoq-home-'), LESSON).stdout).toMatch(/^draft: /m);
    }
  );

  it.each([
    'the `retry` helper',
    'see src/api for it',
    'rate-limit.ts was missed',
    'useRateLimit was missed',
    'RATE_LIMIT was missed',
    'needs @acme/http',
  ])('refuses project detail when learning is not turned off: %s', (text) => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const result = prepare(root, home, lessonWith({ text }));

    expect(result.status).toBe(3);
  });

  it('treats an unknown category, empty text, or oversized text as a usage error', () => {
    const root = dir('qoq-learn-');
    const home = dir('qoq-home-');
    const usage = (changes: Record<string, string>): number | null =>
      prepare(root, home, lessonWith(changes)).status;

    expect(usage({ category: 'vibes' })).toBe(2);
    expect(usage({ text: '  ' })).toBe(2);
    expect(usage({ text: 'a'.repeat(501) })).toBe(2);
  });

  it('counts --due only without a subcommand', () => {
    const home = dir('qoq-home-');
    const result = prepare(dir('qoq-learn-'), home, [...LESSON, '--due']);

    expect(result.stdout).toMatch(/^draft: /m);
    expect(existsSync(join(home, '.claude'))).toBe(false);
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
