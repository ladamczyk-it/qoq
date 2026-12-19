import { formatRunFooter, formatRunSummary, formatSummaryRow } from './summary.ts';

import type { IRunReporter, TToolName } from './types.ts';

const noop = (): void => undefined;

const withTrailingNewline = (text: string): string =>
  text === '' || text.endsWith('\n') ? text : `${text}\n`;

export const createPlainReporter = (
  write: (text: string) => void,
  names: Record<TToolName, string>
): IRunReporter => {
  const buffers = new Map<TToolName, string>();
  const failed: TToolName[] = [];

  return {
    onToolStart: noop,
    onToolProgress: noop,
    onToolOutput: (tool, _stream, chunk) => {
      buffers.set(tool, (buffers.get(tool) ?? '') + chunk);
    },
    onToolFinish: (tool, outcome) => {
      if (outcome.status === 'findings' || outcome.status === 'crashed') {
        failed.push(tool);
      }
      write(`${formatSummaryRow({ name: names[tool], outcome })}\n`);
    },
    finish: (summary, wallMs) => {
      for (const tool of failed) {
        write(`\n── ${names[tool]} ──\n${withTrailingNewline(buffers.get(tool) ?? '')}`);
      }
      const sumMs = summary.entries.reduce((sum, { outcome }) => sum + outcome.durationMs, 0);
      write(formatRunSummary(summary));
      write(formatRunFooter(wallMs, sumMs));
      return Promise.resolve();
    },
  };
};

export const createSilentReporter = (
  writeErr: (text: string) => void,
  names: Record<TToolName, string>
): IRunReporter => ({
  onToolStart: noop,
  onToolProgress: noop,
  onToolOutput: noop,
  onToolFinish: (tool, outcome) => {
    if (outcome.status === 'crashed') {
      writeErr(`${names[tool]} crashed: ${outcome.reason}\n`);
    }
  },
  finish: () => Promise.resolve(),
});
