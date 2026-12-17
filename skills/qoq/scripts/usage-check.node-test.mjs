// node --test skills/qoq/scripts/usage-check.node-test.mjs
//
// The two halves are tested the way they're used: the pure functions directly,
// and the flag parsing through a subprocess, since exit 2 is the contract for a
// bad limit, and the agy read against a fake binary. The Claude fetch isn't tested — it's one call to one endpoint, and a test
// that mocks it only proves the mock.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { agyUsage, parseArgs, parseLimit, verdict } from './usage-check.mjs';

const SCRIPT = new URL('usage-check.mjs', import.meta.url).pathname;
const usage = (session, week) => ({
  five_hour: { utilization: session },
  seven_day: { utilization: week },
});

test('a missing limit defaults to 100', () => {
  assert.equal(parseLimit('session-limit', undefined), 100);
});

test('0 is a real limit, not a missing one', () => {
  assert.equal(parseLimit('session-limit', '0'), 0);
});

test('a limit outside 0-100 or not a number is rejected', () => {
  for (const bad of ['101', '-1', '90abc', '', 'all']) {
    assert.throws(() => parseLimit('weekly-limit', bad), /between 0 and 100/);
  }
});

test('under both limits proceeds and reports headroom', () => {
  const { ok, lines } = verdict('claude', usage(10, 20), [80, 90]);
  assert.equal(ok, true);
  assert.match(lines[0], /claude session \(5h\): 10% used of 80% allowed — 70% headroom/);
  assert.equal(lines.length, 2);
});

test('at the limit counts as reached, and names engine and window', () => {
  const { ok, lines } = verdict('agy', usage(80, 20), [80, 90]);
  assert.equal(ok, false);
  assert.equal(lines.at(-1), 'LIMIT REACHED: agy session (5h)');
});

test('nothing left is USED UP, and headroom never goes negative', () => {
  const { lines } = verdict('agy', usage(100, 95), [80, 90]);
  assert.match(lines[0], /0% headroom/);
  assert.equal(lines.at(-1), 'USED UP: agy session (5h), weekly (7d)');
});

test('a plain flag caps both engines and a suffixed one wins', () => {
  assert.deepEqual(
    parseArgs(['--session-limit-agy', '90', '--session-limit', '60', '--check', 'claude,agy']),
    { claude: [60, 100], agy: [90, 100] }
  );
});

test('a suffixed flag leaves the other engine unchecked', () => {
  const check = ['--check', 'claude,agy'];
  assert.deepEqual(parseArgs(['--weekly-limit-agy', '80', ...check]), { agy: [100, 80] });
  assert.deepEqual(parseArgs(['--weekly-limit-cc', '80', ...check]), { claude: [100, 80] });
});

test('only the engines --check names are gated, claude by default', () => {
  assert.deepEqual(parseArgs(['--session-limit', '60']), { claude: [60, 100] });
  assert.deepEqual(parseArgs(['--session-limit', '60', '--check', 'agy']), { agy: [60, 100] });
});

test('a misspelled flag, a missing value or an unknown engine is rejected', () => {
  assert.throws(() => parseArgs(['--sesion-limit', '60']), /unknown argument/);
  assert.throws(() => parseArgs(['--session-limit-agy']), /between 0 and 100/);
  assert.throws(() => parseArgs(['--check', 'codex']), /claude and agy/);
});

const agyReply = (session, week) =>
  JSON.stringify({
    command: {
      data: {
        groups: [
          { name: 'Claude and GPT models', buckets: [] },
          {
            name: 'Gemini Models',
            buckets: [
              { window: 'weekly', remaining_fraction: week },
              { window: '5h', remaining_fraction: session },
            ],
          },
        ],
      },
    },
  });

test('agy remaining becomes used, floored, from the Gemini group', () => {
  assert.deepEqual(agyUsage(agyReply(0.9, 0.001)), {
    five_hour: { utilization: 10 },
    seven_day: { utilization: 99 },
  });
  assert.throws(() => agyUsage(agyReply(undefined, 1)), /no 5h quota/);
});

const runAgy = (body) => {
  const bin = join(mkdtempSync(join(tmpdir(), 'qoq-agy-')), 'agy');
  writeFileSync(bin, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return spawnSync(process.execPath, [SCRIPT, '--session-limit', '50', '--check', 'agy'], {
    encoding: 'utf8',
    env: { ...process.env, AGY_BIN: bin },
  });
};

test('an agy limit reached exits 1', () => {
  const run = runAgy(`echo '${agyReply(0.2, 1)}'`);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /LIMIT REACHED: agy session/);
});

test('an unreadable agy quota is reported and does not stop the run', () => {
  const run = runAgy('exit 3');
  assert.equal(run.status, 0);
  assert.match(run.stdout, /^agy usage unavailable: agy \/usage exited 3/);
});

test('a bad limit exits 2 before any network call', () => {
  const run = spawnSync(process.execPath, [SCRIPT, '--session-limit', 'lots'], {
    encoding: 'utf8',
  });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /--session-limit must be a percentage/);
});

// `.claude/skills/qoq` is a symlink, and argv[1] arrives unresolved through it.
// The guard once compared it raw, so the gate exited 0 having checked nothing.
test('runs when invoked through a symlinked skill directory', () => {
  const link = join(mkdtempSync(join(tmpdir(), 'qoq-usage-')), 'scripts');
  symlinkSync(dirname(SCRIPT), link);
  const run = spawnSync(
    process.execPath,
    [join(link, 'usage-check.mjs'), '--session-limit', 'lots'],
    {
      encoding: 'utf8',
    }
  );
  assert.equal(run.status, 2);
});
