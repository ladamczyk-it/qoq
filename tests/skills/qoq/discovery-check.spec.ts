// The contract is the exit code plus stdout, so the test drives the script the
// way the skill does: as a subprocess, reading only what a caller reads.

import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/discovery-check.mjs', import.meta.url)
);
const RECORD_DIR = ['node_modules', '@ladamczyk', 'qoq-cli', 'bin'] as const;

interface IRunResult {
  status: number | null;
  stdout: string;
}

interface IFixtureOptions {
  lock?: string;
  manifest?: string;
  record?: string | undefined;
}

interface IDiscoveryPayload {
  hash: string;
  test?: string;
  proposed: Record<string, unknown>;
  unresolved: string[];
}

const run = (project: string): IRunResult => {
  const { status, stdout } = spawnSync(process.execPath, [SCRIPT, '--project', project], {
    encoding: 'utf8',
  });
  return { status, stdout: stdout.trim() };
};

const parse = (stdout: string): IDiscoveryPayload => JSON.parse(stdout) as IDiscoveryPayload;

// Everything below drives the stale path, which now stops the run outright when
// the CLI is absent — so every fixture has it installed.
const hashOf = (project: string): string => parse(run(project).stdout).hash;

const fixture = ({
  lock = '{"v":1}',
  manifest = '{"scripts":{"test":"vitest"}}',
  record,
}: IFixtureOptions = {}): string => {
  const project = mkdtempSync(join(tmpdir(), 'discovery-check-'));
  writeFileSync(join(project, 'package.json'), manifest);
  writeFileSync(join(project, 'package-lock.json'), lock);
  mkdirSync(join(project, 'node_modules', '@ladamczyk', 'qoq-cli'), { recursive: true });
  if (record !== undefined) {
    mkdirSync(join(project, ...RECORD_DIR), { recursive: true });
    writeFileSync(join(project, ...RECORD_DIR, 'qoq-skill-discovery.json'), record);
  }
  return project;
};

describe('discovery-check', () => {
  // The hash the script reports when it says re-discover is the one a fresh
  // record must carry, so writing it back has to satisfy the next run.
  it('uses a record carrying the current hash instead of re-deriving it', () => {
    const project = fixture();
    const { status, stdout } = run(project);
    expect(status).toBe(1);

    const record = JSON.stringify({ hash: parse(stdout).hash, test: 'npm test' });
    const { status: second, stdout: contents } = run(fixture({ record }));
    expect(second).toBe(0);
    expect(parse(contents).test).toBe('npm test');
  });

  // The tree the record's runner/react/CLI answers were derived from moved.
  it('marks the record stale when a watched dependency appears in the lockfile', () => {
    const hash = hashOf(fixture());
    const project = fixture({
      lock: '{"packages":{"node_modules/@testing-library/react":{}}}',
      record: JSON.stringify({ hash }),
    });
    expect(run(project).status).toBe(1);
  });

  // The reason the whole file isn't hashed: a lockfile moves whenever any
  // transitive dependency does, and none of those change a word of the record.
  it('ignores an unrelated lockfile change', () => {
    const hash = hashOf(fixture());
    const project = fixture({
      lock: '{"packages":{"node_modules/left-pad":{"version":"1.3.0"}}}',
      record: JSON.stringify({ hash }),
    });
    expect(run(project).status).toBe(0);
  });

  // Same reason, on the manifest side: semantic-release bumps `version` on every
  // release commit, and the record has no stake in it.
  it('ignores a version bump in package.json', () => {
    const hash = hashOf(fixture());
    const project = fixture({
      manifest: '{"version":"2.0.0","scripts":{"test":"vitest"}}',
      record: JSON.stringify({ hash }),
    });
    expect(run(project).status).toBe(0);
  });

  it('ignores a reordered scripts block', () => {
    const hash = hashOf(fixture({ manifest: '{"scripts":{"a":"x","b":"y"}}' }));
    const project = fixture({
      manifest: '{"scripts":{"b":"y","a":"x"}}',
      record: JSON.stringify({ hash }),
    });
    expect(run(project).status).toBe(0);
  });

  // The case the lockfile alone would miss: renaming a script leaves the tree
  // untouched, and every command field on the record quotes those scripts.
  it('marks the record stale when a package.json script is renamed', () => {
    const hash = hashOf(fixture());
    const project = fixture({
      manifest: '{"scripts":{"test:ci":"vitest"}}',
      record: JSON.stringify({ hash }),
    });
    expect(run(project).status).toBe(1);
  });

  it('asks for a fresh record when missing', () => {
    expect(run(fixture()).status).toBe(1);
  });

  // The half the agent no longer derives. Everything here is reading rather than
  // judgement, and doing it twice — once here to hash, once in the agent — is how
  // the two answers come to disagree.
  it('proposes the mechanical fields in the stale payload', () => {
    const manifest = JSON.stringify({
      scripts: { test: 'vitest', build: 'tsc' },
      devDependencies: { vitest: '^3.0.0', '@testing-library/react': '^16.0.0' },
    });
    const { proposed } = parse(run(fixture({ manifest })).stdout);

    expect(proposed['test']).toBe('npm test');
    expect(proposed['build']).toBe('npm run build');
    expect(proposed['runner']).toBe('vitest');
    expect(proposed['react']).toBe(true);
    // vitest ships globals off; jest ships them on. The absence of the key means
    // opposite things, and a wrong answer writes specs that cannot execute.
    expect(proposed['globals']).toBe(false);
    // Never null, never "" — both read as "there is one" to a presence check.
    expect(proposed).not.toHaveProperty('conventions');
  });

  it('leaves runner and globals to the agent for an unknown runner', () => {
    const manifest = JSON.stringify({ scripts: { test: 'node --test' } });
    const { proposed, unresolved } = parse(run(fixture({ manifest })).stdout);

    expect(unresolved).toContain('runner');
    expect(unresolved).toContain('globals');
    expect(proposed).not.toHaveProperty('runner');
  });

  // The one field that stays the agent's every time: both runners take a path
  // positionally, so a default is easy to write and easy to be wrong about.
  it('always leaves test:one unresolved', () => {
    expect(parse(run(fixture()).stdout).unresolved).toContain('test:one');
  });

  it('asks about build when no build script exists instead of inventing one', () => {
    const manifest = JSON.stringify({ scripts: { test: 'vitest' } });
    const { proposed, unresolved } = parse(run(fixture({ manifest })).stdout);

    expect(unresolved).toContain('build');
    expect(proposed).not.toHaveProperty('build');
  });

  // The gate runs the project's qoq:check and qoq:fix verbatim, so a project
  // without them is asked to add them, and no other script name stands in.
  it('proposes qoq:check and qoq:fix from their scripts and asks when missing', () => {
    const withThem = JSON.stringify({
      scripts: { test: 'vitest', 'qoq:check': 'qoq --check', 'qoq:fix': 'qoq --fix' },
    });
    const { proposed } = parse(run(fixture({ manifest: withThem })).stdout);
    expect(proposed['qoq:check']).toBe('npm run qoq:check');
    expect(proposed['qoq:fix']).toBe('npm run qoq:fix');

    const without = JSON.stringify({ scripts: { test: 'vitest', lint: 'qoq --check' } });
    const { proposed: p, unresolved } = parse(run(fixture({ manifest: without })).stdout);
    expect(unresolved).toContain('qoq:check');
    expect(unresolved).toContain('qoq:fix');
    expect(p).not.toHaveProperty('qoq:check');
  });

  it('does not watch the CLI package', () => {
    const project = mkdtempSync(join(tmpdir(), 'discovery-check-'));
    writeFileSync(join(project, 'package.json'), '{"scripts":{"test":"vitest"}}');
    expect(run(project).status).toBe(1);
  });

  it('treats an unparsable record as missing rather than half-read', () => {
    expect(run(fixture({ record: '{ truncated' })).status).toBe(1);
  });

  // The skill's agents are sync-agents.mjs's business, not the hash's: a skill
  // upgrade that ships a changed agent refreshes the project's copies for a few
  // file reads, and dispatching a whole discovery run to re-confirm project
  // answers nobody touched is the cost this gate exists to avoid. The fixture is a
  // copy of the script with its own agents/ beside it, which is where it would
  // look if it still cared.
  it('ignores a changed agent file in the skill', () => {
    const skill = mkdtempSync(join(tmpdir(), 'discovery-check-skill-'));
    mkdirSync(join(skill, 'scripts'));
    mkdirSync(join(skill, 'agents'));
    copyFileSync(SCRIPT, join(skill, 'scripts', 'discovery-check.mjs'));
    writeFileSync(join(skill, 'agents', 'qoq-sheriff.md'), 'first version\n');

    const project = fixture();
    const script = join(skill, 'scripts', 'discovery-check.mjs');
    const hashWith = (): string =>
      spawnSync(process.execPath, [script, '--project', project], {
        encoding: 'utf8',
      }).stdout.trim();

    const before = hashWith();
    writeFileSync(join(skill, 'agents', 'qoq-sheriff.md'), 'second version\n');

    expect(hashWith()).toBe(before);
  });
});
