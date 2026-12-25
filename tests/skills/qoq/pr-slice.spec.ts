import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../../../skills/qoq/scripts/pr-slice.mjs', import.meta.url));

let repo: string;

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });

const write = (path: string, content: string) => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
};

const commit = (subject: string) => {
  git('add', '-A');
  git('commit', '-qm', subject, '--allow-empty');
};

const lines = (n: number) => 'x\n'.repeat(n);

const plan = (marks: string[]) => {
  write(
    '.qoq/plans/p/index.md',
    [
      '| # | Milestone |',
      '| --- | --- |',
      ...marks.map((_, i) => `| M${i + 1} | [n](m${i + 1}.md) |`),
    ].join('\n')
  );
  marks.forEach((mark, i) =>
    write(`.qoq/plans/p/m${i + 1}.md`, mark ? `**Releasable:** ${mark}\n` : 'none\n')
  );
};

const deliver = (n: number, size: number) => {
  write(`src/m${n}.ts`, lines(size));
  commit(`feat: m${n}`);
  commit(`docs(plan): deliver M${n}`);
};

// A qoq bin answering `config --json` with the given config.
const qoqBin = (config: object) => {
  write(
    '.git/fake-qoq.js',
    `console.log(process.argv[2] === '--help' ? '  config  print it' : ${JSON.stringify(JSON.stringify({ config }))});`
  );
  return join(repo, '.git/fake-qoq.js');
};

const slice = (args: string[], config: object = { prLines: 100 }, path = process.env.PATH) =>
  spawnSync(process.execPath, [script, ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, PATH: path, QOQ_BIN: qoqBin(config) },
  }).stdout.trim();

const cut = (...flags: string[]) =>
  slice(['cut', '.qoq/plans/p', ...flags])
    .split('\n')
    .map((line) => line.replace(/ [0-9a-f]{8} /, ' '))
    .filter((line) => line !== 'base main');

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'pr-slice-'));
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  commit('base');
  git('switch', '-qc', 'plan/p');
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe('pr-slice cut', () => {
  it('waits under the target, then cuts at the earlier releasable delivery', () => {
    plan(['yes', 'yes']);
    deliver(1, 40);
    expect(cut()).toStrictEqual(['wait 40/100', 'stack']);
    deliver(2, 90);
    expect(cut()).toStrictEqual(['cut plan/p-1 M1 40', 'wait 90/100', 'stack plan/p-1']);
  });

  it('never cuts after a milestone that is not releasable', () => {
    plan(['no', 'yes']);
    deliver(1, 80);
    deliver(2, 80);
    expect(cut()).toStrictEqual([
      'cut plan/p-1 M1,M2 160 oversized',
      'wait 0/100',
      'stack plan/p-1',
    ]);
  });

  it('leaves lockfiles, plans, snapshots and generated files out of the count', () => {
    plan(['yes']);
    write('.gitattributes', 'gen.ts linguist-generated=true\n');
    commit('chore: attributes');
    write('gen.ts', lines(500));
    write('package-lock.json', lines(500));
    write('src/__snapshots__/a.snap', lines(500));
    write('.qoq/plans/p/notes.md', lines(500));
    deliver(1, 10);
    expect(cut()).toStrictEqual(['wait 11/100', 'stack']);
  });

  it('--final sends what is left as the plan branch itself', () => {
    plan(['yes', 'yes']);
    deliver(1, 70);
    deliver(2, 70);
    expect(cut('--final')).toStrictEqual([
      'cut plan/p-1 M1 70',
      'top plan/p M2 70',
      'stack plan/p-1 plan/p',
    ]);
  });

  it('reads a milestone with no Releasable line as not releasable', () => {
    plan(['', 'yes']);
    deliver(1, 80);
    deliver(2, 80);
    expect(cut()[0]).toBe('cut plan/p-1 M1,M2 160 oversized');
  });

  it('prints off under `prLines: false`, and starts from the plan base branch', () => {
    plan(['yes']);
    expect(slice(['cut', '.qoq/plans/p'], { prLines: false })).toBe('off');
    git('branch', 'develop', 'main');
    write(
      '.qoq/plans/p/index.md',
      `**Base branch:** develop\n${'| # | Milestone |\n| --- | --- |\n| M1 | [n](m1.md) |'}`
    );
    deliver(1, 10);
    expect(slice(['cut', '.qoq/plans/p'])).toMatch(/^base develop\n/);
  });

  it('cuts at once what another repo waits on, and names what blocks this one', () => {
    const root = mkdtempSync(join(tmpdir(), 'pr-slice-feature-'));
    renameSync(repo, join(root, 'api'));
    repo = join(root, 'api');
    const put = (path: string, content: string) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    };
    const rows = (deps: string) =>
      `| # | Milestone | Status | Depends on |\n| --- | --- | --- | --- |\n| M1 | [n](m1.md) | todo | ${deps} |\n`;
    put('feature.json', '{"repos":[{"name":"api","path":"api"},{"name":"web","path":"web"}]}');
    put(
      '.qoq/feature/f/brd.md',
      '| # | Milestone | Status | Depends on |\n| --- | --- | --- | --- |\n\n| Repo | Plan |\n| --- | --- |\n| api | .qoq/plans/p |\n| web | .qoq/plans/w |\n'
    );
    write(
      '.qoq/plans/p/index.md',
      `**Feature:** f · ../.qoq/feature/f/brd.md\n\n${rows('web:M1')}`
    );
    write('.qoq/plans/p/m1.md', '**Releasable:** yes\n');
    put('web/.qoq/plans/w/index.md', rows('api:M1'));
    put('web/.qoq/plans/w/m1.md', '**PR:** https://github.com/o/web/pull/3\n');
    deliver(1, 10);
    const out = slice(['cut', '.qoq/plans/p']);
    expect(out).toMatch(/cut plan\/p-1 \w+ M1/);
    expect(out).toContain('blocked-by plan/p-1 web:M1 https://github.com/o/web/pull/3');
    rmSync(root, { recursive: true, force: true });
  });
});

describe('pr-slice preflight', () => {
  const preflight = (gh: string, config: object = {}) => {
    const bin = join(repo, 'fake-bin');
    write('fake-bin/gh', `#!/bin/sh\n${gh}\n`);
    execFileSync('chmod', ['+x', join(bin, 'gh')]);
    return slice(['preflight'], config, `${bin}:${process.env.PATH}`);
  };

  const ghAt = (version: string, extension: string) => `
case "$1" in
  --version) echo "gh version ${version} (2026-01-01)" ;;
  extension) echo "${extension}" ;;
  repo) echo '{"mergeCommitAllowed":true}' ;;
esac`;

  it('is off under `prLines: false`', () => {
    expect(preflight(ghAt('2.108.0', ''), { prLines: false })).toBe('off');
  });

  it('needs only branches without a remote', () => {
    expect(preflight(ghAt('1.0.0', ''))).toMatch(/^branches-only:/);
  });

  it('asks for setup on an old gh or a missing extension, and passes a current pair', () => {
    git('remote', 'add', 'origin', 'https://github.com/o/r.git');
    expect(preflight(ghAt('2.46.0', ''))).toMatch(/^setup: .*2\.90\.0.*found 2\.46\.0/);
    expect(preflight(ghAt('2.108.0', ''))).toMatch(/extension install/);
    expect(preflight(ghAt('2.108.0', 'gh stack\tgithub/gh-stack\tv0.3.0'))).toBe('ready');
  });
});
