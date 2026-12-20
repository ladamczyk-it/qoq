// The two halves are tested the way they're used: the pure functions directly,
// and the flag parsing through a subprocess, since exit 2 is the contract for a
// bad limit, and the agy read against a fake binary. The Claude fetch isn't tested — it's one call to one endpoint, and a test
// that mocks it only proves the mock.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  agyUsage,
  parseArgs,
  parseLimit,
  verdict,
} from '../../../skills/qoq/scripts/usage-check.mjs';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/usage-check.mjs', import.meta.url)
);

const usage = (session: number, week: number) => ({
  five_hour: { utilization: session },
  seven_day: { utilization: week },
});

const agyReply = (session: number | undefined, week: number): string =>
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

const runAgy = (body: string): SpawnSyncReturns<string> => {
  const bin = join(mkdtempSync(join(tmpdir(), 'qoq-agy-')), 'agy');
  writeFileSync(bin, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return spawnSync(process.execPath, [SCRIPT, '--session-limit', '50', '--check', 'agy'], {
    encoding: 'utf8',
    env: { ...process.env, AGY_BIN: bin },
  });
};

describe('usage-check', () => {
  it('defaults a missing limit to 100', () => {
    expect(parseLimit('session-limit', undefined)).toBe(100);
  });

  it('treats 0 as a real limit, not a missing one', () => {
    expect(parseLimit('session-limit', '0')).toBe(0);
  });

  it.each(['101', '-1', '90abc', '', 'all'])(
    'rejects a limit outside 0-100 or not a number: %j',
    (bad) => {
      expect(() => parseLimit('weekly-limit', bad)).toThrow(/between 0 and 100/);
    }
  );

  it('proceeds and reports headroom when under both limits', () => {
    const { ok, lines } = verdict('claude', usage(10, 20), [80, 90]);
    expect(ok).toBe(true);
    expect(lines[0]).toMatch(/claude session \(5h\): 10% used of 80% allowed — 70% headroom/);
    expect(lines).toHaveLength(2);
  });

  it('counts reaching the limit as reached and names engine and window', () => {
    const { ok, lines } = verdict('agy', usage(80, 20), [80, 90]);
    expect(ok).toBe(false);
    expect(lines.at(-1)).toBe('LIMIT REACHED: agy session (5h)');
  });

  it('reports USED UP when nothing is left and never lets headroom go negative', () => {
    const { lines } = verdict('agy', usage(100, 95), [80, 90]);
    expect(lines[0]).toMatch(/0% headroom/);
    expect(lines.at(-1)).toBe('USED UP: agy session (5h), weekly (7d)');
  });

  it('caps both engines with a plain flag and lets a suffixed one win', () => {
    expect(
      parseArgs(['--session-limit-agy', '90', '--session-limit', '60', '--check', 'claude,agy'])
    ).toStrictEqual({ claude: [60, 100], agy: [90, 100] });
  });

  it('leaves the other engine unchecked with a suffixed flag', () => {
    const check = ['--check', 'claude,agy'];
    expect(parseArgs(['--weekly-limit-agy', '80', ...check])).toStrictEqual({ agy: [100, 80] });
    expect(parseArgs(['--weekly-limit-cc', '80', ...check])).toStrictEqual({ claude: [100, 80] });
  });

  it('gates only the engines --check names, claude by default', () => {
    expect(parseArgs(['--session-limit', '60'])).toStrictEqual({ claude: [60, 100] });
    expect(parseArgs(['--session-limit', '60', '--check', 'agy'])).toStrictEqual({
      agy: [60, 100],
    });
  });

  it('rejects a misspelled flag, a missing value or an unknown engine', () => {
    expect(() => parseArgs(['--sesion-limit', '60'])).toThrow(/unknown argument/);
    expect(() => parseArgs(['--session-limit-agy'])).toThrow(/between 0 and 100/);
    expect(() => parseArgs(['--check', 'codex'])).toThrow(/claude and agy/);
  });

  it('converts agy remaining to used, floored, from the Gemini group', () => {
    expect(agyUsage(agyReply(0.9, 0.001))).toStrictEqual({
      five_hour: { utilization: 10 },
      seven_day: { utilization: 99 },
    });
    expect(() => agyUsage(agyReply(undefined, 1))).toThrow(/no 5h quota/);
  });

  it('exits 1 when an agy limit is reached', () => {
    const run = runAgy(`echo '${agyReply(0.2, 1)}'`);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/LIMIT REACHED: agy session/);
  });

  it('reports an unreadable agy quota without stopping the run', () => {
    const run = runAgy('exit 3');
    expect(run.status).toBe(0);
    expect(run.stdout).toMatch(/^agy usage unavailable: agy \/usage exited 3/);
  });

  it('exits 2 for a bad limit before any network call', () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--session-limit', 'lots'], {
      encoding: 'utf8',
    });
    expect(run.status).toBe(2);
    expect(run.stderr).toMatch(/--session-limit must be a percentage/);
  });

  // `.claude/skills/qoq` is a symlink, and argv[1] arrives unresolved through it.
  // The guard once compared it raw, so the gate exited 0 having checked nothing.
  it('runs when invoked through a symlinked skill directory', () => {
    const link = join(mkdtempSync(join(tmpdir(), 'qoq-usage-')), 'scripts');
    symlinkSync(dirname(SCRIPT), link);
    const run = spawnSync(
      process.execPath,
      [join(link, 'usage-check.mjs'), '--session-limit', 'lots'],
      {
        encoding: 'utf8',
      }
    );
    expect(run.status).toBe(2);
  });
});
