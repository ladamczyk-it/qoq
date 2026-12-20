// The contract is the exit code `plan` branches on and the counts that produce
// it, so the tests drive the script as a subprocess against a throwaway project
// directory — the store lives inside it, so nothing here can teach this
// machine's estimator nonsense.
//
// What's worth asserting is everything a reader can't check by eye: that a
// delivered-but-escalated ticket counts as a miss, that the majority boundary
// lands on the side it's meant to, that the tier lanes stay separate, and that
// split beats escalate when nothing delivers the bucket at all.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('../../../skills/qoq/scripts/estimate.mjs', import.meta.url));

interface IEstimatePayload {
  verdict: string;
  tier: string;
  tierChange: string | null;
  attempts: number;
  misses: number;
  undelivered: number;
  scopeExpansions: number;
  recentMisses: Array<{ summary: string }>;
  lessons: Array<{ text: string; kind: string; category: string }>;
}

interface ILessonEntry {
  text: string;
  kind: string;
  category: string;
}

interface IWorld {
  root: string;
  run: (...extra: string[]) => SpawnSyncReturns<string>;
  estimate: (tier: string, ...extra: string[]) => SpawnSyncReturns<string>;
  landed: (tier: string, attempts: number, ...extra: string[]) => SpawnSyncReturns<string>;
  blocked: (tier: string, ...extra: string[]) => SpawnSyncReturns<string>;
}

const world = (): IWorld => {
  const root = mkdtempSync(join(tmpdir(), 'qoq-project-'));

  const run = (...extra: string[]): SpawnSyncReturns<string> =>
    spawnSync(process.execPath, [SCRIPT, ...extra, '--project', root], { encoding: 'utf8' });

  const estimate = (tier: string, ...extra: string[]): SpawnSyncReturns<string> =>
    run(
      '--tags',
      'architectural,mechanical',
      '--stack',
      'react',
      '--size',
      'S',
      '--tier',
      tier,
      ...extra
    );

  const record = (
    tier: string,
    outcome: string,
    attempts: number,
    ...extra: string[]
  ): SpawnSyncReturns<string> =>
    run(
      '--record',
      '--tags',
      'architectural,mechanical',
      '--stack',
      'react',
      '--tier',
      tier,
      '--outcome',
      outcome,
      '--attempts',
      String(attempts),
      '--attribution',
      'as-estimated',
      ...extra
    );

  // Delivered after `attempts` tries. More than three means it only landed
  // after an escalation, which is this call having rated the tier wrong.
  const landed = (tier: string, attempts: number, ...extra: string[]): SpawnSyncReturns<string> =>
    record(tier, 'success', attempts, ...extra);

  // Never delivered — the ticket ended blocked with nowhere left to escalate.
  const blocked = (tier: string, ...extra: string[]): SpawnSyncReturns<string> =>
    record(tier, 'failure', 3, ...extra);

  return { root, run, estimate, landed, blocked };
};

const json = (result: SpawnSyncReturns<string>): IEstimatePayload =>
  JSON.parse(result.stdout) as IEstimatePayload;

describe('estimate', () => {
  it('returns the baseline pick untouched for an unknown bucket', () => {
    const result = world().estimate('haiku');

    expect(result.status).toBe(0);
    expect(json(result).verdict).toBe('baseline');
    expect(json(result).tierChange).toBeNull();
  });

  it('stores outcomes in the project and reads them back on the next call', () => {
    const w = world();

    expect(w.landed('haiku', 1).status).toBe(0);
    expect(existsSync(join(w.root, '.claude', 'qoq-estimator.json'))).toBe(true);
    expect(json(w.estimate('haiku')).attempts).toBe(1);
  });

  it('opens the verdict on the third outcome', () => {
    const w = world();

    w.landed('haiku', 4);
    w.landed('haiku', 4);

    expect(json(w.estimate('haiku')).verdict).toBe('baseline');

    w.landed('haiku', 4);

    expect(json(w.estimate('haiku')).verdict).toBe('escalate');
  });

  it('moves the pick one rung up for a tier that keeps missing', () => {
    const w = world();

    w.landed('haiku', 4);
    w.landed('haiku', 4);
    w.landed('haiku', 1);

    const result = w.estimate('haiku');

    expect(result.status).toBe(1);
    expect(json(result).verdict).toBe('escalate');
    expect(json(result).tier).toBe('sonnet');
    expect(json(result).tierChange).toBe('haiku→sonnet');
  });

  it('does not count landing inside the three-attempt budget as a miss', () => {
    const w = world();

    w.landed('sonnet', 1);
    w.landed('sonnet', 2);
    w.landed('sonnet', 3);

    const result = w.estimate('sonnet');

    expect(result.status).toBe(0);
    expect(json(result).verdict).toBe('confident');
    expect(json(result).misses).toBe(0);
  });

  it('counts a delivered ticket that needed an escalation as a miss', () => {
    const w = world();

    w.landed('haiku', 4);

    expect(json(w.estimate('haiku')).misses).toBe(1);
  });

  it('keeps the pick standing when exactly half are missing', () => {
    const w = world();

    w.landed('haiku', 4);
    w.landed('haiku', 4);
    w.landed('haiku', 1);
    w.landed('haiku', 1);

    const result = w.estimate('haiku');

    expect(result.status).toBe(0);
    expect(json(result).verdict).toBe('confident');
  });

  it('keeps the tier lanes separate', () => {
    const w = world();

    w.landed('haiku', 4);
    w.landed('haiku', 4);
    w.landed('haiku', 4);

    // The same bucket, one rung up: haiku's record says nothing about sonnet.
    const result = w.estimate('sonnet');

    expect(result.status).toBe(0);
    expect(json(result).verdict).toBe('baseline');
    expect(json(result).attempts).toBe(0);
  });

  it.each(['haiku', 'sonnet', 'session'])(
    'reports split for %s when nothing delivers the bucket',
    (tier) => {
      const w = world();

      w.blocked('haiku');
      w.blocked('sonnet');
      w.blocked('session');

      const result = w.estimate(tier);

      expect(result.status).toBe(2);
      expect(json(result).verdict).toBe('split');
      // Split is about the ticket, not the model, so nothing is escalated.
      expect(json(result).tierChange).toBeNull();
    }
  );

  it('prefers split over escalate when nothing delivers', () => {
    const w = world();

    w.blocked('haiku');
    w.blocked('haiku');
    w.blocked('haiku');

    expect(w.estimate('haiku').status).toBe(2);
  });

  it('reports retries that eventually landed as escalate, never split', () => {
    const w = world();

    w.landed('haiku', 4);
    w.landed('haiku', 4);
    w.landed('haiku', 4);

    const result = w.estimate('haiku');

    expect(result.status).toBe(1);
    expect(json(result).undelivered).toBe(0);
  });

  it('reports the miss at the top rung with no tier change', () => {
    const w = world();

    w.landed('session', 4);
    w.landed('session', 4);
    w.landed('session', 4);

    const result = w.estimate('session');

    expect(result.status).toBe(1);
    expect(json(result).tier).toBe('session');
    expect(json(result).tierChange).toBeNull();
  });

  it('counts scope expansion without reaching a verdict', () => {
    const w = world();

    for (let index = 0; index < 5; index += 1) {
      w.run(
        '--record',
        '--tags',
        'architectural,mechanical',
        '--stack',
        'react',
        '--tier',
        'haiku',
        '--outcome',
        'failure',
        '--attempts',
        '3',
        '--attribution',
        'scope-expansion'
      );
    }

    const result = w.estimate('haiku');

    expect(result.status).toBe(0);
    expect(json(result).verdict).toBe('baseline');
    expect(json(result).scopeExpansions).toBe(5);
  });
});

describe('estimate buckets and lessons', () => {
  it('normalizes tag order and case into one bucket', () => {
    const w = world();

    w.landed('haiku', 4);

    const result = w.run(
      '--tags',
      'Mechanical, architectural',
      '--stack',
      'React',
      '--size',
      'S',
      '--tier',
      'haiku'
    );

    expect(json(result).attempts).toBe(1);
  });

  it('logs only misses with their summary', () => {
    const w = world();

    w.landed('haiku', 1, '--summary', 'landed clean');
    w.blocked('haiku', '--summary', 'the blocker');

    const { recentMisses } = json(w.estimate('haiku'));

    expect(recentMisses).toHaveLength(1);
    expect(recentMisses[0]?.summary).toBe('the blocker');
  });

  it('stops on a corrupt store rather than resetting every bucket', () => {
    const w = world();

    w.landed('haiku', 1);
    writeFileSync(join(w.root, '.claude', 'qoq-estimator.json'), 'not json');

    const result = w.estimate('haiku');

    expect(result.status).toBe(4);
    expect(result.stderr).toMatch(/unreadable calibration file/);
  });

  it('treats a missing or unknown tier as a usage error', () => {
    const w = world();

    expect(w.run('--tags', 'a', '--stack', 'react', '--size', 'S').status).toBe(4);
    expect(w.estimate('opus').status).toBe(4);
    expect(w.run('--tags', 'a', '--stack', 'react', '--tier', 'haiku').status).toBe(4);
  });

  it('scopes planning lessons to their own bucket and stack', () => {
    const w = world();
    const lesson = (tags: string, stack: string, text: string): SpawnSyncReturns<string> =>
      w.run(
        '--lesson',
        '--kind',
        'planning',
        '--tags',
        tags,
        '--stack',
        stack,
        '--category',
        'ticket-context',
        '--text',
        text
      );

    expect(lesson('mechanical,architectural', 'react', 'name the migration').status).toBe(0);
    expect(lesson('pattern-repeat', 'react', 'same stack, other shape').status).toBe(0);
    expect(lesson('mechanical,architectural', 'nestjs', 'other stack').status).toBe(0);

    expect(json(w.estimate('haiku')).lessons.map(({ text }) => text)).toStrictEqual([
      'name the migration',
    ]);
    const stackLessons = JSON.parse(
      w.run('--lessons', '--stack', 'react').stdout
    ) as ILessonEntry[];
    expect(stackLessons.map(({ text }) => text)).toStrictEqual([
      'name the migration',
      'same stack, other shape',
    ]);
    expect(json(w.estimate('haiku')).verdict).toBe('baseline');
  });

  it('stores skill lessons beside planning ones and preserves their kind', () => {
    const w = world();

    expect(
      w.run(
        '--lesson',
        '--kind',
        'skill',
        '--tags',
        'mechanical,architectural',
        '--stack',
        'react',
        '--category',
        'steering',
        '--text',
        'brief omits the wrapper'
      ).status
    ).toBe(0);
    expect(
      json(w.estimate('haiku')).lessons.map(({ kind, category }) => [kind, category])
    ).toStrictEqual([['skill', 'steering']]);
  });

  it('requires a valid kind, a matching category, and non-blank text for a lesson', () => {
    const w = world();
    const lesson = (kind: string, category: string, text: string): number | null =>
      w.run(
        '--lesson',
        '--kind',
        kind,
        '--tags',
        'a',
        '--stack',
        'react',
        '--category',
        category,
        '--text',
        text
      ).status;

    expect(lesson('planning', 'vibes', 'x')).toBe(4);
    expect(lesson('planning', 'steering', 'x')).toBe(4);
    expect(lesson('code', 'navigation', 'x')).toBe(4);
    expect(lesson('planning', 'contract', ' ')).toBe(4);
  });
});
