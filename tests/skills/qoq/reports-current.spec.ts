// The contract is the exit code, so the test drives the script the way
// a CLI caller does: as a subprocess, reading the code and nothing else.

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/reports-current.mjs', import.meta.url)
);

const run = (...args: string[]): number | null =>
  spawnSync(process.execPath, [SCRIPT, ...args]).status;

// mtimes are set explicitly — writing files in order is not a reliable clock.
const at = (path: string, seconds: number): void => utimesSync(path, seconds, seconds);

interface IFixtureOptions {
  reportAt?: number;
  sourceAt: number;
}

const fixture = ({ reportAt, sourceAt }: IFixtureOptions): { reports: string; src: string } => {
  const root = mkdtempSync(join(tmpdir(), 'reports-current-'));
  const reports = join(root, 'report');
  const src = join(root, 'src');
  mkdirSync(reports);
  mkdirSync(join(src, 'nested'), { recursive: true });

  if (reportAt !== undefined) {
    writeFileSync(join(reports, 'eslint-report.json'), '{}');
    at(join(reports, 'eslint-report.json'), reportAt);
  }
  writeFileSync(join(src, 'nested', 'a.ts'), '');
  at(join(src, 'nested', 'a.ts'), sourceAt);

  return { reports, src };
};

describe('reports-current', () => {
  it('treats reports newer than every source file as current', () => {
    const { reports, src } = fixture({ reportAt: 2000, sourceAt: 1000 });
    expect(run(reports, src)).toBe(0);
  });

  it('treats a source file touched after the reports as stale', () => {
    const { reports, src } = fixture({ reportAt: 1000, sourceAt: 2000 });
    expect(run(reports, src)).toBe(1);
  });

  it('counts nested source files because the walk is recursive', () => {
    const { reports, src } = fixture({ reportAt: 1500, sourceAt: 2000 });
    expect(run(reports, join(src, 'nested'))).toBe(1);
  });

  it('treats no reports at all as stale, not current', () => {
    const { reports, src } = fixture({ sourceAt: 1000 });
    expect(run(reports, src)).toBe(1);
  });

  it('treats a missing scope argument as a usage error, not a verdict', () => {
    const { reports } = fixture({ reportAt: 2000, sourceAt: 1000 });
    expect(run(reports)).toBe(2);
  });

  it('marks the set stale when a justify-disable report is older than the sources', () => {
    const { reports, src } = fixture({ reportAt: 3000, sourceAt: 2000 });
    writeFileSync(join(reports, 'justify-disable-report.json'), '{}');
    at(join(reports, 'justify-disable-report.json'), 1000);
    expect(run(reports, src)).toBe(1);
  });
});
