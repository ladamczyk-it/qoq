// The rule every test writer used to apply by hand: what counts as new stderr.
// Driven as a subprocess, the way an agent runs it, reading stdout and the exit code.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/stderr-new.mjs', import.meta.url)
);

interface IStderrEntry {
  message: string;
  files: string[];
  count: number;
}

interface IRunInput {
  baseline?: IStderrEntry[];
  report: IStderrEntry[];
}

const run = ({ baseline, report }: IRunInput, ...flags: string[]): SpawnSyncReturns<string> => {
  const dir = mkdtempSync(join(tmpdir(), 'stderr-new-'));
  const b = join(dir, 'baseline.json');
  const r = join(dir, 'report.json');
  if (baseline) {
    writeFileSync(b, JSON.stringify({ entries: baseline }));
  }
  writeFileSync(r, JSON.stringify({ entries: report }));
  return spawnSync(process.execPath, [SCRIPT, b, r, ...flags], { encoding: 'utf8' });
};

const act: IStderrEntry = {
  message: 'Warning: An update was not wrapped in act(...)\n  at Foo',
  files: ['a.test.tsx'],
  count: 1,
};

describe('stderr-new', () => {
  it('reports a message the baseline lacks as new, with its full text', () => {
    const { stdout, status } = run({ baseline: [], report: [act] });
    expect(status).toBe(3);
    expect(stdout).toMatch(
      /^NEW Warning: An update was not wrapped in act\(\.\.\.\) — a\.test\.tsx$/m
    );
    expect(stdout).toMatch(/^ {4} {2}at Foo$/m);
  });

  it('reports a known message from a file the baseline did not name as new, for that file only', () => {
    const { stdout, status } = run({
      baseline: [act],
      report: [{ ...act, files: ['a.test.tsx', 'b.test.tsx'] }],
    });
    expect(status).toBe(3);
    expect(stdout).toMatch(/^NEW .* — b\.test\.tsx$/m);
  });

  it('does not treat a higher count alone as new', () => {
    const { stdout, status } = run({ baseline: [act], report: [{ ...act, count: 9 }] });
    expect(status).toBe(0);
    expect(stdout).toMatch(/^0 new, 1 in baseline$/m);
  });

  it('counts a missing baseline as empty', () => {
    const { status } = run({ report: [act] });
    expect(status).toBe(3);
  });

  it('lists the baseline entries the run still has with --accepted', () => {
    const { stdout } = run({ baseline: [act], report: [act] }, '--accepted');
    expect(stdout).toMatch(
      /^ACCEPTED Warning: An update was not wrapped in act\(\.\.\.\) — a\.test\.tsx$/m
    );
  });

  it('ignores numbers, hex ids and absolute paths, as the digest groups, and prints the original', () => {
    const at = (ms: string, id: string, root: string): IStderrEntry => ({
      message: `request ${id} to ${root}/src/a.ts took ${ms}ms`,
      files: ['a.test.ts'],
      count: 1,
    });
    const same = run({
      baseline: [at('12', '0x1f', '/home/a')],
      report: [at('48', '0x9c', '/ci/b')],
    });
    expect(same.status).toBe(0);
    const added = run({ report: [at('48', '0x9c', '/ci/b')] });
    expect(added.stdout).toMatch(/^NEW request 0x9c to \/ci\/b\/src\/a\.ts took 48ms — /m);
  });

  it('merges the files of baseline entries that now share a key', () => {
    const took = (ms: number, file: string): IStderrEntry => ({
      message: `took ${ms}ms`,
      files: [file],
      count: 1,
    });
    const { status } = run({
      baseline: [took(1, 'a.test.ts'), took(2, 'b.test.ts')],
      report: [{ ...took(3, 'a.test.ts'), files: ['a.test.ts', 'b.test.ts'] }],
    });
    expect(status).toBe(0);
  });

  it('returns no verdict when the report is missing', () => {
    const { status } = spawnSync(process.execPath, [
      SCRIPT,
      '/nonexistent/b.json',
      '/nonexistent/r.json',
    ]);
    expect(status).toBe(2);
  });
});
