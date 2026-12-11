// node --test skills/qoq/scripts/stderr-new.node-test.mjs
//
// The rule every test writer used to apply by hand: what counts as new stderr.
// Driven as a subprocess, the way an agent runs it, reading stdout and the exit code.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const SCRIPT = new URL('stderr-new.mjs', import.meta.url).pathname;

const run = ({ baseline, report }, ...flags) => {
  const dir = mkdtempSync(join(tmpdir(), 'stderr-new-'));
  const b = join(dir, 'baseline.json');
  const r = join(dir, 'report.json');
  if (baseline) {
    writeFileSync(b, JSON.stringify({ entries: baseline }));
  }
  writeFileSync(r, JSON.stringify({ entries: report }));
  return spawnSync(process.execPath, [SCRIPT, b, r, ...flags], { encoding: 'utf8' });
};

const act = {
  message: 'Warning: An update was not wrapped in act(...)\n  at Foo',
  files: ['a.test.tsx'],
  count: 1,
};

test('a message the baseline lacks is new, with its full text', () => {
  const { stdout, status } = run({ baseline: [], report: [act] });
  assert.equal(status, 3);
  assert.match(stdout, /^NEW Warning: An update was not wrapped in act\(\.\.\.\) — a\.test\.tsx$/m);
  assert.match(stdout, /^ {4} {2}at Foo$/m);
});

test('a known message from a file the baseline did not name is new, for that file only', () => {
  const { stdout, status } = run({
    baseline: [act],
    report: [{ ...act, files: ['a.test.tsx', 'b.test.tsx'] }],
  });
  assert.equal(status, 3);
  assert.match(stdout, /^NEW .* — b\.test\.tsx$/m);
});

test('a higher count alone is not new', () => {
  const { stdout, status } = run({ baseline: [act], report: [{ ...act, count: 9 }] });
  assert.equal(status, 0);
  assert.match(stdout, /^0 new, 1 in baseline$/m);
});

test('a missing baseline counts as empty', () => {
  const { status } = run({ report: [act] });
  assert.equal(status, 3);
});

test('--accepted lists the baseline entries the run still has', () => {
  const { stdout } = run({ baseline: [act], report: [act] }, '--accepted');
  assert.match(
    stdout,
    /^ACCEPTED Warning: An update was not wrapped in act\(\.\.\.\) — a\.test\.tsx$/m
  );
});

test('a missing report is no verdict', () => {
  const { status } = spawnSync(process.execPath, [
    SCRIPT,
    '/nonexistent/b.json',
    '/nonexistent/r.json',
  ]);
  assert.equal(status, 2);
});
