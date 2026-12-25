// The contract is the JSON a chief of staff and a repo session both branch on:
// which repo milestone may start, what it waits on, and which master milestone
// is due its integration check. Driven as a subprocess over a throwaway parent
// folder, because the files on disk are the whole input.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { index, parent } from './feature.fixture.ts';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/feature-status.mjs', import.meta.url)
);

interface IMilestoneStatus {
  id: string;
  name: string;
  file: string;
  status: string;
  runnable: boolean;
  waitingOn: string[];
}

interface IRepoStatus {
  name: string;
  planStatus: string;
  next: IMilestoneStatus | null;
}

interface IMasterStatus {
  id: string;
  integrationDue: boolean;
}

interface IFeatureReport {
  repos: IRepoStatus[];
  master: IMasterStatus[];
}

const run = (root: string): IFeatureReport => {
  const { status, stdout } = spawnSync(
    process.execPath,
    [SCRIPT, '--root', root, '--feature', 'track-io'],
    { encoding: 'utf8' }
  );
  expect(status).toBe(0);
  return JSON.parse(stdout) as IFeatureReport;
};

const repo = (report: IFeatureReport, name: string): IRepoStatus => {
  const found = report.repos.find((r) => r.name === name);
  if (!found) {
    throw new Error(`repo ${name} not found in report`);
  }
  return found;
};

describe('feature-status', () => {
  it('waits on the provider milestone named by a consumer milestone', () => {
    const report = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('approved', [['M1', 'in-progress', 'none', 'M1']]),
        ui: index('approved', [['M1', 'todo', 'be:M1', 'M1']]),
      })
    );

    expect(repo(report, 'be').next).toStrictEqual({
      id: 'M1',
      name: 'X',
      file: 'm.md',
      status: 'in-progress',
      runnable: true,
      waitingOn: [],
    });
    expect(repo(report, 'ui').next?.runnable).toBe(false);
    expect(repo(report, 'ui').next?.waitingOn).toStrictEqual(['be:M1']);
  });

  it('unblocks the consumer on delivery and marks integration due only when every repo is delivered', () => {
    const partial = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('approved', [['M1', 'delivered 2026-11-20', 'none', 'M1']]),
        ui: index('approved', [['M1', 'todo', 'be:M1', 'M1']]),
      })
    );
    expect(repo(partial, 'ui').next?.runnable).toBe(true);
    expect(partial.master[0]?.integrationDue).toBe(false);

    const full = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('approved', [['M1', 'delivered 2026-11-20', 'none', 'M1']]),
        ui: index('approved', [['M1', 'delivered 2026-11-21', 'be:M1', 'M1']]),
      })
    );
    expect(full.master[0]?.integrationDue).toBe(true);
  });

  it('waits for M1 to pass its integration check before starting repo work for M2', () => {
    const report = run(
      parent({
        master: [
          ['M1', 'todo', 'none'],
          ['M2', 'todo', 'M1'],
        ],
        be: index('approved', [
          ['M1', 'delivered 2026-11-20', 'none', 'M1'],
          ['M2', 'todo', 'M1', 'M2'],
        ]),
      })
    );

    expect(repo(report, 'be').next?.waitingOn).toStrictEqual(['M1']);
    expect(repo(report, 'be').next?.runnable).toBe(false);
  });

  it('blocks on an unknown cross-repo reference instead of passing', () => {
    const report = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('approved', [['M1', 'todo', 'telemetry:M1', 'M1']]),
      })
    );

    expect(repo(report, 'be').next?.runnable).toBe(false);
    expect(repo(report, 'be').next?.waitingOn).toStrictEqual(['telemetry:M1']);
  });

  it('never marks a missing or draft plan runnable', () => {
    const report = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('draft', [['M1', 'todo', 'none', 'M1']]),
      })
    );

    expect(repo(report, 'be').planStatus).toBe('draft');
    expect(repo(report, 'be').next?.runnable).toBe(false);
    expect(repo(report, 'ui').planStatus).toBe('missing');
    expect(repo(report, 'ui').next).toBeNull();
  });

  it('exits 1 with the reason when feature.json is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'qoq-feature-'));
    const { status, stderr } = spawnSync(
      process.execPath,
      [SCRIPT, '--root', root, '--feature', 'x'],
      { encoding: 'utf8' }
    );

    expect(status).toBe(1);
    expect(stderr).toMatch(/no feature\.json/);
  });

  it('gives a repo with no changes needed no next milestone and no required plan', () => {
    const root = parent({
      master: [['M1', 'todo', 'none']],
      be: index('approved', [['M1', 'todo', 'none', 'M1']]),
    });
    const brd = join(root, '.qoq', 'feature', 'track-io', 'brd.md');
    writeFileSync(
      brd,
      readFileSync(brd, 'utf8').replace(
        '| ui   | `.qoq/plans/2026-11-19-track-io` |',
        '| ui   | none |'
      )
    );
    const report = run(root);

    expect(repo(report, 'ui').planStatus).toBe('none');
    expect(repo(report, 'ui').next).toBeNull();
    expect(repo(report, 'be').next?.runnable).toBe(true);
  });

  it('skips a blocked milestone for a later ready one', () => {
    const report = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('approved', [['M1', 'todo', 'none', 'M1']]),
        ui: index('approved', [
          ['M1', 'todo', 'be:M1', 'M1'],
          ['M2', 'todo', 'none', 'M1'],
        ]),
      })
    );

    expect(repo(report, 'ui').next?.id).toBe('M2');
    expect(repo(report, 'ui').next?.runnable).toBe(true);
  });

  it('keeps an in-progress milestone next even when another is ready', () => {
    const report = run(
      parent({
        master: [['M1', 'todo', 'none']],
        be: index('approved', [
          ['M1', 'todo', 'none', 'M1'],
          ['M2', 'in-progress', 'none', 'M1'],
        ]),
      })
    );

    expect(repo(report, 'be').next?.id).toBe('M2');
  });
});
