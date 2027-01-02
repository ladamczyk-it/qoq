// Driven as a subprocess: the contract is stdout, the exit code and what ends up
// on disk in a throwaway project.

import { createHash } from 'node:crypto';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../skills/qoq/scripts/doctor.mjs', import.meta.url));

const project = (files: Record<string, string> = {}): string => {
  const root = mkdtempSync(join(tmpdir(), 'qoq-doctor-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
};

const run = (mode: string, root: string): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [SCRIPT, mode, '--project', root], { encoding: 'utf8' });

const read = (root: string, path: string): string => readFileSync(join(root, path), 'utf8');

const OLD_LAYOUT = {
  'plans/2026-01-01-x/index.md': 'index',
  'plans/2026-01-01-x/m1-first.md': 'milestone',
  'plans/notes.md': 'not a plan',
  'feature/pay/brd.md': 'brd',
  '.claude/qoq-estimator.json': '{}',
};

describe('doctor check', () => {
  it('writes nothing', () => {
    const root = project(OLD_LAYOUT);

    const result = run('check', root);

    expect(result.status).toBe(0);
    expect(existsSync(join(root, '.gitignore'))).toBe(false);
    expect(existsSync(join(root, '.qoq'))).toBe(false);
    expect(existsSync(join(root, '.claude/rules'))).toBe(false);
    expect(result.stdout).toContain('plans/2026-01-01-x -> .qoq/plans/2026-01-01-x');
    expect(result.stdout).toContain('plans/notes.md');
  });
});

describe('doctor apply', () => {
  it('moves the old layout and leaves what is not a plan', () => {
    const root = project(OLD_LAYOUT);

    run('apply', root);

    expect(read(root, '.qoq/plans/2026-01-01-x/index.md')).toBe('index');
    expect(read(root, '.qoq/feature/pay/brd.md')).toBe('brd');
    expect(read(root, '.qoq/estimator.json')).toBe('{}');
    expect(read(root, 'plans/notes.md')).toBe('not a plan');
  });

  it('never overwrites a destination', () => {
    const root = project({ '.claude/qoq-estimator.json': 'old', '.qoq/estimator.json': 'new' });

    const result = run('apply', root);

    expect(read(root, '.qoq/estimator.json')).toBe('new');
    expect(read(root, '.claude/qoq-estimator.json')).toBe('old');
    expect(result.stdout).toContain('both exist');
  });

  it('adds only the .gitignore entries no spelling already covers', () => {
    const root = project({ '.gitignore': '/.claude/skills/\n**/*.local.md' });

    run('apply', root);
    run('apply', root);

    expect(read(root, '.gitignore').split('\n').filter(Boolean)).toStrictEqual([
      '/.claude/skills/',
      '**/*.local.md',
      '*.local.json',
      '.qoq',
    ]);
  });

  it('counts .qoq/* as ignoring .qoq already', () => {
    const root = project({ '.gitignore': '.qoq/*\n' });

    run('apply', root);

    expect(read(root, '.gitignore').split('\n')).not.toContain('.qoq');
  });

  it('removes older ignore rules replaced by qoq', () => {
    const root = project({
      '.gitignore': [
        '# keep comment',
        'node_modules',
        '.claude/skills',
        '/.claude/agents/',
        '**/.claude/agents',
        '*.local.json',
        '*.local.md',
        '.qoq/cache/',
        '.qoq/reports/',
        '.qoq/discovery.json',
        '/plans/',
        '**/plans',
        'plans',
        '!plans',
        '',
      ].join('\n'),
    });

    const preview = run('check', root);
    expect(preview.stdout).toContain('remove /.claude/agents/');
    expect(preview.stdout).not.toContain('remove **/.claude/agents');
    expect(preview.stdout).toContain('remove .qoq/cache/');
    expect(preview.stdout).toContain('remove .qoq/reports/');
    expect(preview.stdout).toContain('remove .qoq/discovery.json');
    expect(preview.stdout).not.toContain('remove /plans/');
    expect(preview.stdout).not.toContain('remove **/plans');
    expect(preview.stdout).not.toContain('remove plans');
    expect(preview.stdout).toContain('add .qoq');

    run('apply', root);

    expect(read(root, '.gitignore')).toBe(
      [
        '# keep comment',
        'node_modules',
        '.claude/skills',
        '**/.claude/agents',
        '*.local.json',
        '*.local.md',
        '/plans/',
        '**/plans',
        'plans',
        '!plans',
        '.qoq',
        '',
      ].join('\n')
    );

    const again = run('check', root);
    expect(again.stdout).toContain('## gitignore\nnothing to do');
  });

  it('keeps /plans/ in .gitignore when plans/ has a non-qoq entry or collision', () => {
    const withNote = project({
      '.gitignore': '.claude/skills\n*.local.json\n*.local.md\n.qoq\n/plans/\n',
      'plans/2026-01-01-x/index.md': 'index',
      'plans/2026-01-01-x/m1-first.md': 'milestone',
      'plans/notes.md': 'keep me',
    });

    run('apply', withNote);
    expect(read(withNote, '.gitignore').split('\n')).toContain('/plans/');

    const withCollision = project({
      '.gitignore': '.claude/skills\n*.local.json\n*.local.md\n.qoq\n/plans/\n',
      'plans/2026-01-01-x/index.md': 'old',
      'plans/2026-01-01-x/m1-first.md': 'old',
      '.qoq/plans/2026-01-01-x/index.md': 'new',
      '.qoq/plans/2026-01-01-x/m1-first.md': 'new',
    });

    run('apply', withCollision);
    expect(read(withCollision, '.gitignore').split('\n')).toContain('/plans/');
  });

  it('removes root-anchored /plans/ once only qoq plans are moved out', () => {
    const root = project({
      '.gitignore': '.claude/skills\n*.local.json\n*.local.md\n.qoq\n/plans/\n**/plans\nplans\n',
      'plans/2026-01-01-x/index.md': 'index',
      'plans/2026-01-01-x/m1-first.md': 'milestone',
    });

    const result = run('apply', root);

    expect(result.stdout).toContain('remove /plans/');
    expect(existsSync(join(root, 'plans'))).toBe(false);
    expect(read(root, '.gitignore').split('\n').filter(Boolean)).toStrictEqual([
      '.claude/skills',
      '*.local.json',
      '*.local.md',
      '.qoq',
      '**/plans',
      'plans',
    ]);
  });

  it('merges the plugin into settings.json and keeps other keys', () => {
    const root = project({
      '.claude/settings.json': JSON.stringify({
        model: 'x',
        enabledPlugins: { qoq: true, 'other@m': true },
      }),
    });

    run('apply', root);

    const settings = JSON.parse(read(root, '.claude/settings.json'));
    expect(settings.model).toBe('x');
    expect(settings.enabledPlugins).toStrictEqual({
      'other@m': true,
      'qoq@qoq-agent-skills': true,
    });
    expect(settings.extraKnownMarketplaces['qoq-agent-skills'].source.repo).toBe(
      'ladamczyk-it/qoq'
    );
  });

  it('leaves invalid settings.json untouched and reports it', () => {
    const root = project({ '.claude/settings.json': '{ broken' });

    const result = run('apply', root);

    expect(read(root, '.claude/settings.json')).toBe('{ broken');
    expect(result.stdout).toContain('not valid JSON');
  });

  it('copies missing example rules with their hash and keeps an existing one', () => {
    const root = project({ '.claude/rules/qoq-code.md': 'mine' });

    run('apply', root);

    expect(read(root, '.claude/rules/qoq.md')).toMatch(/\n<!-- qoq asset [0-9a-f]{7} -->\n$/);
    expect(read(root, '.claude/rules/qoq-code.md')).toBe('mine');
  });
});

describe('doctor rule drift', () => {
  it('reports a copy with an old hash as changed, and the rest as current', () => {
    const root = project();
    run('apply', root);
    const stale = read(root, '.claude/rules/qoq-code.md').replace(/asset \w+/, 'asset 0000000');
    writeFileSync(join(root, '.claude/rules/qoq-code.md'), stale);

    const result = run('check', root);

    expect(result.stdout).toMatch(/qoq-code\.md: changed/);
    expect(result.stdout).toMatch(/qoq-tests\.md: current/);
  });

  it('lists other rules as merge candidates', () => {
    const root = project({ '.claude/rules/style.md': 'x' });

    expect(run('check', root).stdout).toContain('.claude/rules/style.md');
  });
});

describe('doctor in a feature parent folder', () => {
  it('only moves the feature folder', () => {
    const root = project({ 'feature.json': '{}', 'feature/pay/brd.md': 'brd' });

    run('apply', root);

    expect(read(root, '.qoq/feature/pay/brd.md')).toBe('brd');
    expect(existsSync(join(root, '.gitignore'))).toBe(false);
    expect(existsSync(join(root, '.claude'))).toBe(false);
  });
});

describe('doctor agents', () => {
  const sha = (text: string): string =>
    createHash('sha256').update(text).digest('hex').slice(0, 16);
  const copies = () =>
    project({
      '.claude/agents/qoq-a.md': 'ours',
      '.claude/agents/qoq-b.md': 'edited',
      '.claude/agents/mine.md': 'mine',
      '.claude/agents/.qoq-agents.json': JSON.stringify({
        'qoq-a.md': sha('ours'),
        'qoq-b.md': sha('as written'),
      }),
    });

  it('removes only the copies that are still what qoq wrote', () => {
    const root = copies();

    const result = run('apply', root);

    expect(existsSync(join(root, '.claude/agents/qoq-a.md'))).toBe(false);
    expect(existsSync(join(root, '.claude/agents/.qoq-agents.json'))).toBe(false);
    expect(read(root, '.claude/agents/qoq-b.md')).toBe('edited');
    expect(read(root, '.claude/agents/mine.md')).toBe('mine');
    expect(existsSync(join(root, '.claude/agents'))).toBe(true);
    expect(result.stdout).toContain('kept (edited here): .claude/agents/qoq-b.md');
    expect(result.stdout).not.toContain('removed .claude/agents\n');
  });

  it('removes .claude/agents once removing unedited copies leaves it empty', () => {
    const root = project({
      '.claude/agents/qoq-a.md': 'ours',
      '.claude/agents/.qoq-agents.json': JSON.stringify({
        'qoq-a.md': sha('ours'),
      }),
    });

    const preview = run('check', root);
    expect(preview.stdout).toContain('remove .claude/agents\n');
    expect(existsSync(join(root, '.claude/agents'))).toBe(true);

    const applied = run('apply', root);
    expect(applied.stdout).toContain('removed .claude/agents\n');
    expect(existsSync(join(root, '.claude/agents'))).toBe(false);
  });

  it('removes an already-empty .claude/agents directory when no manifest exists', () => {
    const root = project({
      '.gitignore': '.claude/skills\n*.local.json\n*.local.md\n.qoq\n.claude/agents/*\n',
    });
    mkdirSync(join(root, '.claude/agents'), { recursive: true });

    expect(run('check', root).stdout).toContain('remove .claude/agents\n');
    expect(existsSync(join(root, '.claude/agents'))).toBe(true);

    const applied = run('apply', root);
    expect(applied.stdout).toContain('removed .claude/agents\n');
    expect(applied.stdout).toContain('remove .claude/agents/*');
    expect(existsSync(join(root, '.claude/agents'))).toBe(false);
    expect(read(root, '.gitignore').split('\n')).not.toContain('.claude/agents/*');
  });

  it('keeps .claude/agents ignore rules when files remain in .claude/agents', () => {
    const withKept = project({
      '.gitignore': '.claude/skills\n*.local.json\n*.local.md\n.qoq\n.claude/agents\n',
      '.claude/agents/qoq-a.md': 'edited',
      '.claude/agents/.qoq-agents.json': JSON.stringify({
        'qoq-a.md': sha('as written'),
      }),
    });

    run('apply', withKept);
    expect(read(withKept, '.gitignore').split('\n')).toContain('.claude/agents');

    const withoutManifest = project({
      '.gitignore': '.claude/skills\n*.local.json\n*.local.md\n.qoq\n.claude/agents\n',
      '.claude/agents/mine.md': 'mine',
    });

    run('apply', withoutManifest);
    expect(read(withoutManifest, '.gitignore').split('\n')).toContain('.claude/agents');
  });

  it('check only lists them', () => {
    const root = copies();

    expect(run('check', root).stdout).toContain('remove .claude/agents/qoq-a.md');
    expect(read(root, '.claude/agents/qoq-a.md')).toBe('ours');
  });
});
