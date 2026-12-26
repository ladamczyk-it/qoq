import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { describe, expect, it } from 'vitest';

import { grade, rerunReason, SETS, toEvals } from '../../scripts/evals.js';

const readJson = (path: string) =>
  JSON.parse(readFileSync(path, 'utf8')) as Record<keyof typeof SETS, Record<string, unknown>>;
const evalNow = { id: 1, name: 'plan-a', prompt: 'p', assertions: ['a', 'b'] };
const grading = (a: boolean, b: boolean) => ({
  expectations: [
    { text: 'a', passed: a },
    { text: 'b', passed: b },
  ],
});

describe('grade', () => {
  it('accepts any score as the first run and keeps its failures', () => {
    expect(grade(evalNow, [grading(true, false)], undefined, undefined)).toStrictEqual({
      score: '1/2',
      runs: 1,
      failed: ['b'],
      drops: [],
    });
  });

  it('reports a new failure even when the score is unchanged', () => {
    const { score, drops } = grade(evalNow, [grading(false, true)], { failed: ['b'] }, evalNow);

    expect(score).toBe('1/2');
    expect(drops).toStrictEqual(['a']);
  });

  it('counts an assertion as failed when any run failed it', () => {
    const { score, failed } = grade(
      evalNow,
      [grading(true, true), grading(true, false)],
      undefined,
      undefined
    );

    expect(score).toBe('1/2');
    expect(failed).toStrictEqual(['b']);
  });

  it('treats every failure as new when the accepted run lists none', () => {
    expect(grade(evalNow, [grading(true, false)], { failed: null }, evalNow).drops).toStrictEqual([
      'b',
    ]);
  });

  it('does not call a failed assertion a drop when the accepted run never had it', () => {
    const before = { ...evalNow, assertions: ['a'] };

    expect(grade(evalNow, [grading(true, false)], { failed: [] }, before).drops).toStrictEqual([]);
  });

  it('rejects a grading that leaves an assertion out', () => {
    const partial = { expectations: [{ text: 'a', passed: true }] };

    expect(() => grade(evalNow, [partial], undefined, undefined)).toThrow('b');
  });

  it("reads the trigger runner's results", () => {
    const [triggers] = toEvals([{ query: 'a' }, { query: 'b' }]);
    const results = [
      { query: 'a', pass: true },
      { query: 'b', pass: false },
    ];

    expect(grade(triggers, [{ results }], undefined, undefined).failed).toStrictEqual(['b']);
  });
});

describe('rerunReason', () => {
  it('asks for a run when there is none, or when one is flagged', () => {
    expect(rerunReason(evalNow, undefined, undefined)).toBe('never run');
    expect(rerunReason(evalNow, { rerun: 'why' }, evalNow)).toBe('why');
  });

  it('names the edited fields and ignores a rename', () => {
    expect(rerunReason(evalNow, {}, { ...evalNow, prompt: 'old' })).toContain('prompt');
    expect(rerunReason(evalNow, {}, { ...evalNow, name: 'old' })).toBeUndefined();
  });

  it('does not trust a run whose commit is gone', () => {
    expect(rerunReason(evalNow, {}, undefined)).toBeDefined();
  });
});

describe('the eval sets', () => {
  const ledger = readJson('evals/runs.json');
  const prefixes = ['references', 'agents']
    .flatMap((folder) => readdirSync(`skills/qoq/${folder}`))
    .map((file) => basename(file, '.md').replace(/^qoq-/, ''))
    .concat('skill');

  it.each(['qoq', 'qoq-fullstack', 'qoq-trigger'] as const)(
    '%s has unique ids and names, and no orphan run',
    (set) => {
      const evals: { id: number | string; name: string }[] = toEvals(readJson(SETS[set].file));
      const ids = evals.map(({ id }) => String(id));

      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(evals.map(({ name }) => name)).size).toBe(evals.length);
      expect(Object.keys(ledger[set]).filter((id) => !ids.includes(id))).toStrictEqual([]);
    }
  );

  it.each(['qoq', 'qoq-fullstack'] as const)('%s names start with what they test', (set) => {
    const evals: { name: string }[] = toEvals(readJson(SETS[set].file));

    expect(
      evals.filter(({ name }) => !prefixes.some((prefix) => name.startsWith(`${prefix}-`)))
    ).toStrictEqual([]);
  });
});
