import { stripVTControlCharacters } from 'node:util';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { describe, expect, it } from 'vitest';

import {
  formatLogsHint,
  formatRunFooter,
  formatRunSummary,
  formatSummaryRow,
  getRunExitCode,
} from './summary.ts';

import type { IToolOutcome } from './types.ts';

const emptySelfcheck = { lines: [], hasRemovedEntries: false };

describe('formatRunSummary', () => {
  it('should format a findings row with its metric', () => {
    const output = formatRunSummary({
      entries: [
        {
          name: 'Eslint',
          outcome: {
            status: 'findings',
            durationMs: 1234,
            metric: '2 errors, 0 warnings',
            suggestedSkills: [],
          },
        },
      ],
      selfcheckWarnings: emptySelfcheck,
    });

    expect(output).toContain('✖ Eslint — 2 errors, 0 warnings (1.2s)');
  });

  it('should format skipped and crashed rows with their reason', () => {
    const output = formatRunSummary({
      entries: [
        {
          name: 'Stylelint',
          outcome: {
            status: 'skipped',
            durationMs: 0,
            reason: 'not configured',
            suggestedSkills: [],
          },
        },
        {
          name: 'Structurelint',
          outcome: { status: 'crashed', durationMs: 0, reason: 'bad', suggestedSkills: [] },
        },
      ],
      selfcheckWarnings: emptySelfcheck,
    });

    expect(output).toContain('⊘ Stylelint — skipped: not configured (<0.1s)');
    expect(output).toContain('💥 Structurelint — crashed: bad (<0.1s)');
  });

  it('should keep entry order', () => {
    const output = formatRunSummary({
      entries: [
        { name: 'Prettier', outcome: { status: 'done', durationMs: 0, suggestedSkills: [] } },
        {
          name: 'Eslint',
          outcome: { status: 'findings', durationMs: 0, metric: '1 error', suggestedSkills: [] },
        },
      ],
      selfcheckWarnings: emptySelfcheck,
    });

    expect(output.indexOf('Prettier')).toBeLessThan(output.indexOf('Eslint'));
  });

  it('should fall back to the status word', () => {
    const output = formatRunSummary({
      entries: [
        { name: 'Outdated', outcome: { status: 'done', durationMs: 0, suggestedSkills: [] } },
      ],
      selfcheckWarnings: emptySelfcheck,
    });

    expect(output).toContain('✔ Outdated — done (<0.1s)');
  });

  it('should append Selfcheck warnings', () => {
    const output = formatRunSummary({
      entries: [],
      selfcheckWarnings: {
        lines: ['a = 1 — matches the tool default', 'b = 2 — matches the tool default'],
        hasRemovedEntries: false,
      },
    });

    expect(output).toBe(
      '\nConfig health check found 2 redundant entries:\n' +
        '  • a = 1 — matches the tool default\n' +
        '  • b = 2 — matches the tool default\n'
    );
  });

  it('should use the update header for removed entries', () => {
    const output = formatRunSummary({
      entries: [],
      selfcheckWarnings: {
        lines: ["npm — removed, use periodic.tools: ['outdated']"],
        hasRemovedEntries: true,
      },
    });

    expect(output).toBe(
      "\nConfig health check found 1 entries to update:\n  • npm — removed, use periodic.tools: ['outdated']\n"
    );
  });

  it('should use the singular entry for one redundant line', () => {
    const output = formatRunSummary({
      entries: [],
      selfcheckWarnings: { lines: ['x'], hasRemovedEntries: false },
    });

    expect(output).toBe('\nConfig health check found 1 redundant entry:\n  • x\n');
  });

  it('should append nothing when there are no Selfcheck lines', () => {
    const output = formatRunSummary({
      entries: [],
      selfcheckWarnings: { lines: [], hasRemovedEntries: false },
    });

    expect(output).toBe('');
  });

  const mixedRun = {
    entries: [
      {
        name: 'Knip',
        outcome: {
          status: 'crashed' as const,
          durationMs: 0,
          reason: 'bad',
          suggestedSkills: [],
        },
      },
      {
        name: 'Prettier',
        outcome: { status: 'done' as const, durationMs: 0, suggestedSkills: [] },
      },
      {
        name: 'Eslint',
        outcome: {
          status: 'findings' as const,
          durationMs: 1234,
          metric: '2 errors, 0 warnings',
          suggestedSkills: [],
        },
      },
    ],
    selfcheckWarnings: { lines: ['x'], hasRemovedEntries: false },
  };

  it('should keep the summary unchanged without excerpts', () => {
    expect(formatRunSummary(mixedRun)).toBe(
      '💥 Knip — crashed: bad (<0.1s)\n' +
        '✔ Prettier — done (<0.1s)\n' +
        '✖ Eslint — 2 errors, 0 warnings (1.2s)\n' +
        '\nConfig health check found 1 redundant entry:\n  • x\n'
    );
  });

  it('should indent the excerpt under each failing row only', () => {
    expect(
      formatRunSummary(mixedRun, { Knip: ['at a.ts'], Prettier: ['fine'], Eslint: ['b', 'c'] })
    ).toBe(
      '💥 Knip — crashed: bad (<0.1s)\n    at a.ts\n' +
        '✔ Prettier — done (<0.1s)\n' +
        '✖ Eslint — 2 errors, 0 warnings (1.2s)\n    b\n    c\n' +
        '\nConfig health check found 1 redundant entry:\n  • x\n'
    );
  });
});

describe('formatRunFooter', () => {
  it('should format the footer', () => {
    expect(formatRunFooter(2500)).toBe(
      '\n-------------------------\n\nTotal execution time: 2.5s\n'
    );
  });

  it('should compare wall clock with the sum of tool times', () => {
    expect(formatRunFooter(4000, 9500)).toContain(
      'Total execution time: 4.0s · sum of tools 9.5s · saved 5.5s'
    );
    expect(formatRunFooter(4000, 3000)).toContain('saved <0.1s');
  });
});

describe('formatSummaryRow', () => {
  it('should share the row format', () => {
    const entry = {
      name: 'Eslint',
      outcome: {
        status: 'findings' as const,
        durationMs: 1234,
        metric: '2 errors, 0 warnings',
        suggestedSkills: [],
      },
    };

    expect(formatSummaryRow(entry)).toBe('✖ Eslint — 2 errors, 0 warnings (1.2s)');
    expect(formatRunSummary({ entries: [entry], selfcheckWarnings: emptySelfcheck })).toBe(
      '✖ Eslint — 2 errors, 0 warnings (1.2s)\n'
    );
  });
});

describe('getRunExitCode', () => {
  it('should rank crashed over findings over clean', () => {
    const crashed: IToolOutcome = {
      status: 'crashed',
      durationMs: 0,
      reason: 'bad',
      suggestedSkills: [],
    };
    const findings: IToolOutcome = {
      status: 'findings',
      durationMs: 0,
      metric: '1 error',
      suggestedSkills: [],
    };
    const done: IToolOutcome = { status: 'done', durationMs: 0, suggestedSkills: [] };
    const skipped: IToolOutcome = {
      status: 'skipped',
      durationMs: 0,
      reason: 'not configured',
      suggestedSkills: [],
    };

    expect(getRunExitCode([findings, crashed])).toBe(EExitCode.EXCEPTION);
    expect(getRunExitCode([done, findings, skipped])).toBe(EExitCode.ERROR);
    expect(getRunExitCode([done, skipped])).toBe(EExitCode.OK);
  });
});

describe('formatLogsHint', () => {
  it('should format the logs hint', () => {
    expect(stripVTControlCharacters(formatLogsHint())).toBe(
      'Run "qoq logs <tool>" to inspect full output\n'
    );
  });
});
