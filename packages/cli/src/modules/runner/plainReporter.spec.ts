import { stripVTControlCharacters } from 'node:util';

import { describe, expect, it } from 'vitest';

import { createPlainReporter, createSilentReporter } from './plainReporter.ts';
import { selectRunMode } from './types.ts';

import type { IToolOutcome, TToolName } from './types.ts';

const names = {
  eslint: 'Eslint',
  stylelint: 'Stylelint',
  prettier: 'Prettier',
  'check-target': 'Check-target',
} as Record<TToolName, string>;

const done: IToolOutcome = { status: 'done', durationMs: 2000, suggestedSkills: [] };
const findings: IToolOutcome = {
  status: 'findings',
  durationMs: 7500,
  metric: '2 errors, 0 warnings',
  suggestedSkills: [],
};

const collect = (): { writes: string[]; write: (text: string) => void } => {
  const writes: string[] = [];
  return { writes, write: (text) => writes.push(text) };
};

describe('plain reporter', () => {
  it('selects the run mode', () => {
    expect(selectRunMode({ json: 'out' }, undefined, true)).toBe('silent');
    expect(selectRunMode({ warmup: true }, undefined, true)).toBe('silent');
    expect(selectRunMode({ silent: true }, undefined, true)).toBe('silent');
    expect(selectRunMode({}, undefined, true)).toBe('ink');
    expect(selectRunMode({}, undefined, false)).toBe('plain');
    expect(selectRunMode({ ci: true }, undefined, true)).toBe('plain');
    expect(selectRunMode({}, ['a.ts'], true)).toBe('plain');
  });

  it('writes one whole line per finished tool', () => {
    const { writes, write } = collect();
    const reporter = createPlainReporter(write, names);

    reporter.onToolStart('eslint');
    reporter.onToolOutput('eslint', 'stdout', 'src/a.ts\n  1:1 error');
    reporter.onToolProgress('eslint', 'src/a.ts');
    reporter.onToolOutput('stylelint', 'stderr', 'warn');
    reporter.onToolOutput('eslint', 'stdout', ' no-var\n');
    expect(writes).toStrictEqual([]);

    reporter.onToolFinish('eslint', findings);

    expect(writes.map(stripVTControlCharacters)).toStrictEqual([
      '✖ Eslint — 2 errors, 0 warnings (7.5s)\n',
    ]);
  });

  it('prints failing output then the summary', async () => {
    const { writes, write } = collect();
    const reporter = createPlainReporter(write, names);
    reporter.onToolOutput('eslint', 'stdout', 'first ');
    reporter.onToolOutput('prettier', 'stdout', 'prettier noise\n');
    reporter.onToolOutput('eslint', 'stderr', 'second');
    reporter.onToolFinish('eslint', findings);
    reporter.onToolFinish('prettier', done);
    writes.length = 0;

    await reporter.finish(
      {
        entries: [
          { name: 'Eslint', outcome: findings },
          { name: 'Prettier', outcome: done },
        ],
        selfcheckWarnings: { lines: [], hasRemovedEntries: false },
      },
      4000
    );

    expect(stripVTControlCharacters(writes.join(''))).toBe(
      '\n── Eslint ──\nfirst second\n' +
        '✖ Eslint — 2 errors, 0 warnings (7.5s)\n✔ Prettier — done (2.0s)\n' +
        '\n-------------------------\n\nTotal execution time: 4.0s · sum of tools 9.5s · saved 5.5s\n'
    );
  });

  it('prints failing sections in finish order and rows in entry order', async () => {
    const { writes, write } = collect();
    const reporter = createPlainReporter(write, names);
    reporter.onToolOutput('eslint', 'stdout', 'eslint out\n');
    reporter.onToolOutput('stylelint', 'stdout', 'stylelint out\n');
    reporter.onToolFinish('stylelint', findings);
    reporter.onToolFinish('eslint', findings);
    writes.length = 0;

    await reporter.finish(
      {
        entries: [
          { name: 'Eslint', outcome: findings },
          { name: 'Stylelint', outcome: findings },
        ],
        selfcheckWarnings: { lines: [], hasRemovedEntries: false },
      },
      4000
    );

    const text = stripVTControlCharacters(writes.join(''));
    expect(text.indexOf('── Stylelint ──')).toBeLessThan(text.indexOf('── Eslint ──'));
    expect(text.indexOf('✖ Eslint')).toBeLessThan(text.indexOf('✖ Stylelint'));
  });

  it('writes only crash reasons when silent', async () => {
    const { writes, write } = collect();
    const reporter = createSilentReporter(write, names);
    const reason = 'needs @ladamczyk/check-target: run `npm i -D @ladamczyk/check-target`';

    reporter.onToolStart('check-target');
    reporter.onToolOutput('check-target', 'stdout', 'noise');
    reporter.onToolProgress('check-target', 'x');
    reporter.onToolFinish('eslint', done);
    reporter.onToolFinish('eslint', findings);
    reporter.onToolFinish('eslint', {
      status: 'skipped',
      durationMs: 0,
      reason: 'r',
      suggestedSkills: [],
    });
    await reporter.finish(
      { entries: [], selfcheckWarnings: { lines: [], hasRemovedEntries: false } },
      1
    );
    expect(writes).toStrictEqual([]);

    reporter.onToolFinish('check-target', {
      status: 'crashed',
      durationMs: 0,
      reason,
      suggestedSkills: [],
    });

    expect(writes).toStrictEqual([`Check-target crashed: ${reason}\n`]);
  });
});
