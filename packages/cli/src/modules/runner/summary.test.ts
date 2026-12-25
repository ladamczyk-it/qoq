import { stripVTControlCharacters } from 'node:util';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { describe, expect, it, vi } from 'vitest';

import {
  colorizeByOutcome,
  formatLogsHint,
  formatRunFooter,
  formatRunSummary as formatColoredRunSummary,
  formatSummaryRow,
  getRunExitCode,
} from './summary.ts';

import type { IToolOutcome } from './types.ts';

// Colors depend on the TTY and CI, so force them on.
vi.mock('picocolors', async (importOriginal) => {
  const { default: colors } = await importOriginal<{ default: typeof import('picocolors') }>();

  return { default: colors.createColors(true) };
});

const formatRunSummary = (...args: Parameters<typeof formatColoredRunSummary>): string =>
  stripVTControlCharacters(formatColoredRunSummary(...args));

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
        { name: 'Format', outcome: { status: 'done', durationMs: 0, suggestedSkills: [] } },
        {
          name: 'Eslint',
          outcome: { status: 'findings', durationMs: 0, metric: '1 error', suggestedSkills: [] },
        },
      ],
      selfcheckWarnings: emptySelfcheck,
    });

    expect(output.indexOf('Format')).toBeLessThan(output.indexOf('Eslint'));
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
        name: 'Format',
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

  it('should print one row per tool followed by the health check', () => {
    expect(formatRunSummary(mixedRun)).toBe(
      '💥 Knip — crashed: bad (<0.1s)\n' +
        '✔ Format — done (<0.1s)\n' +
        '✖ Eslint — 2 errors, 0 warnings (1.2s)\n' +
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

  it('should end with the sum of tool times', () => {
    expect(formatRunFooter(4000, 9500)).toBe(
      '\n-------------------------\n\nTotal execution time: 4.0s · sum of tools 9.5s\n'
    );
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

    expect(formatSummaryRow(entry)).toBe(
      '\u001B[31m✖ Eslint — 2 errors, 0 warnings\u001B[39m \u001B[90m(1.2s)\u001B[39m'
    );
    expect(formatRunSummary({ entries: [entry], selfcheckWarnings: emptySelfcheck })).toBe(
      '✖ Eslint — 2 errors, 0 warnings (1.2s)\n'
    );
  });
});

describe('colorizeByOutcome', () => {
  it.each([
    ['done', false, 32],
    ['done', true, 33],
    ['findings', false, 31],
    ['crashed', false, 31],
    ['skipped', false, 90],
  ] as const)('should color %s (advisory: %s) with %i', (status, isAdvisory, code) => {
    const outcome = { status, isAdvisory, durationMs: 0, suggestedSkills: [] };

    expect(colorizeByOutcome(outcome, 'x')).toBe(`\u001B[${code}mx\u001B[39m`);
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
    expect(formatLogsHint()).toBe(
      '\n\u001B[90mRun "qoq logs <tool>" to inspect full output\u001B[39m\n'
    );
  });

  it('should say how many lines the run showed', () => {
    expect(stripVTControlCharacters(formatLogsHint(20))).toBe(
      '\nLogs above show up to 20 lines per tool. Run "qoq logs <tool>" to inspect full output\n'
    );
  });
});
