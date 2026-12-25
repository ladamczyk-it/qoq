import { stripVTControlCharacters } from 'util';

import { describe, it, expect } from 'vitest';

import {
  buildKnipReport,
  countKnipErrors,
  formatConfigurationHints,
  formatKnipIssues,
} from './knipReport.ts';

import type { Issue, IssueType } from '@ladamczyk/qoq-knip/api';

type TOptions = Parameters<typeof countKnipErrors>[0];
type TResults = Parameters<typeof countKnipErrors>[1];

const CWD = '/repo';

const makeOptions = (
  included: IssueType[],
  rules: Partial<Record<IssueType, 'error' | 'warn' | 'off'>> = {}
): TOptions =>
  ({
    cwd: CWD,
    includedIssueTypes: Object.fromEntries(included.map((type) => [type, true])),
    rules: Object.fromEntries(included.map((type) => [type, rules[type] ?? 'error'])),
  }) as unknown as TOptions;

const issue = (type: IssueType, file: string, symbol: string, extra: Partial<Issue> = {}): Issue =>
  ({ type, filePath: `${CWD}/${file}`, symbol, ...extra }) as Issue;

const makeResults = (
  issues: Issue[],
  counters: Partial<Record<IssueType, number>> = {}
): TResults => {
  const grouped: Record<string, Record<string, Record<string, Issue>>> = {};

  for (const item of issues) {
    const byFile = (grouped[item.type] ??= {});
    const bySymbol = (byFile[item.filePath] ??= {});

    bySymbol[item.symbol] = item;
  }

  return { issues: grouped, counters } as unknown as TResults;
};

const print = (options: TOptions, results: TResults): string =>
  stripVTControlCharacters(formatKnipIssues(options, results));

describe('countKnipErrors', () => {
  it('counts only included error-severity types', () => {
    const options = makeOptions(['exports', 'cycles'], { cycles: 'warn' });
    const results = makeResults([], { exports: 2, cycles: 3, types: 1 });

    expect(countKnipErrors(options, results)).toBe(2);
  });
});

describe('formatKnipIssues', () => {
  it('prints nothing for warn-only issues', () => {
    const options = makeOptions(['cycles'], { cycles: 'warn' });
    const results = makeResults([issue('cycles', 'src/a.ts', 'a')], { cycles: 1 });

    expect(print(options, results)).toBe('');
  });

  it('prints a section per error type', () => {
    const options = makeOptions(['exports']);
    const results = makeResults([issue('exports', 'src/a.ts', 'foo', { line: 3, col: 14 })]);

    expect(print(options, results)).toBe('Unused exports (1)\n  src/a.ts:3:14  foo');
  });

  it('sorts rows by position', () => {
    const options = makeOptions(['exports']);
    const results = makeResults([
      issue('exports', 'src/b.ts', 'e', { line: 1, col: 1 }),
      issue('exports', 'src/a.ts', 'd', { line: 2, col: 5 }),
      issue('exports', 'src/a.ts', 'c', { line: 2, col: 1 }),
      issue('exports', 'src/a.ts', 'b', { line: 1, col: 9 }),
    ]);

    expect(print(options, results).split('\n').slice(1)).toStrictEqual([
      '  src/a.ts:1:9  b',
      '  src/a.ts:2:1  c',
      '  src/a.ts:2:5  d',
      '  src/b.ts:1:1  e',
    ]);
  });

  it('prints rows without position', () => {
    const options = makeOptions(['files', 'dependencies']);
    const results = makeResults([
      issue('dependencies', 'package.json', 'lodash'),
      issue('files', 'src/dead.ts', 'src/dead.ts'),
    ]);

    expect(print(options, results).split('\n')).toStrictEqual([
      'Unused files (1)',
      '  src/dead.ts',
      'Unused dependencies (1)',
      '  package.json  lodash',
    ]);
  });

  it('joins duplicate and cycle symbols', () => {
    const options = makeOptions(['duplicates', 'cycles']);
    const symbols = (...names: string[]) => names.map((symbol) => ({ symbol }));
    const results = makeResults([
      issue('duplicates', 'src/a.ts', 'a|b', { symbols: symbols('a', 'b') }),
      issue('cycles', 'src/a.ts', 'a|b|c', { symbols: symbols('a', 'b', 'c') }),
    ]);

    expect(print(options, results).split('\n')).toStrictEqual([
      'Duplicate exports (1)',
      '  src/a.ts  a, b',
      'Circular dependencies (1)',
      '  src/a.ts  a → b → c',
    ]);
  });
});

describe('buildKnipReport', () => {
  it("builds knip's json-reporter rows", () => {
    const options = makeOptions(['exports', 'types']);
    const results = makeResults([
      issue('exports', 'src/a.ts', 'foo', { line: 3, col: 14, pos: 40 }),
    ]);

    expect(buildKnipReport(options, results)).toStrictEqual({
      issues: [
        { file: 'src/a.ts', exports: [{ name: 'foo', line: 3, col: 14, pos: 40 }], types: [] },
      ],
      suppressed: [],
    });
  });

  it('keeps warn types and symbol arrays in the report', () => {
    const options = makeOptions(['binaries', 'duplicates', 'cycles'], { cycles: 'warn' });
    const results = makeResults([
      issue('binaries', 'package.json', 'tsc'),
      issue('duplicates', 'src/a.ts', 'a|b', { symbols: [{ symbol: 'a' }, { symbol: 'b' }] }),
      issue('cycles', 'src/a.ts', 'a|c', { symbols: [{ symbol: 'a', line: 1 }, { symbol: 'c' }] }),
    ]);

    expect(buildKnipReport(options, results)).toStrictEqual({
      issues: [
        { file: 'package.json', binaries: [{ name: 'tsc' }], duplicates: [], cycles: [] },
        {
          file: 'src/a.ts',
          binaries: [],
          duplicates: [[{ name: 'a' }, { name: 'b' }]],
          cycles: [[{ name: 'a', line: 1 }, { name: 'c' }]],
        },
      ],
      suppressed: [],
    });
  });
});

describe('formatConfigurationHints', () => {
  const hints = {
    configurationHints: [
      { type: 'ignoreDependencies', identifier: 'lodash', filePath: `${CWD}/package.json` },
    ],
  } as unknown as TResults;

  it('formats configuration hints', () => {
    const options = { cwd: CWD, isDisableConfigHints: false } as unknown as TOptions;

    expect(stripVTControlCharacters(formatConfigurationHints(options, hints))).toBe(
      'Configuration hints (1)\n  package.json  lodash  ignoreDependencies'
    );
  });

  it('prints no hints when disabled', () => {
    const options = { cwd: CWD, isDisableConfigHints: true } as unknown as TOptions;

    expect(formatConfigurationHints(options, hints)).toBe('');
  });
});
