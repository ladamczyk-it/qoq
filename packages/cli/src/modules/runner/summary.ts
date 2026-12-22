import { EExitCode } from '@ladamczyk/qoq-utils';
import c from 'picocolors';

import { formatExecutionTime } from '../../helpers/common.ts';

import type { IToolOutcome } from './types.ts';

export interface IRunSummaryEntry {
  name: string;
  outcome: IToolOutcome;
}

export interface ISelfcheckWarnings {
  lines: string[];
  hasRemovedEntries: boolean;
}

export interface IRunSummary {
  entries: IRunSummaryEntry[];
  selfcheckWarnings: ISelfcheckWarnings;
}

export const STATUS_ICONS: Record<IToolOutcome['status'], string> = {
  done: '✔',
  findings: '✖',
  crashed: '💥',
  skipped: '⊘',
};

export const colorizeByOutcome = (outcome: IToolOutcome, text: string): string => {
  switch (outcome.status) {
    case 'crashed':
    case 'findings':
      return c.red(text);
    case 'skipped':
      return c.gray(text);
    default:
      return outcome.isAdvisory ? c.yellow(text) : c.green(text);
  }
};

export const formatRowDuration = ({ durationMs }: IToolOutcome): string =>
  c.gray(`(${formatExecutionTime(durationMs)})`);

const describeOutcome = (outcome: IToolOutcome): string => {
  switch (outcome.status) {
    case 'crashed':
      return `crashed: ${outcome.reason}`;
    case 'skipped':
      return `skipped: ${outcome.reason}`;
    default:
      return outcome.metric ?? outcome.status;
  }
};

export const formatSummaryRow = ({ name, outcome }: IRunSummaryEntry): string => {
  const label = `${STATUS_ICONS[outcome.status]} ${name} — ${describeOutcome(outcome)}`;

  return `${colorizeByOutcome(outcome, label)} ${formatRowDuration(outcome)}`;
};

const formatSelfcheckHeader = ({ lines, hasRemovedEntries }: ISelfcheckWarnings): string => {
  const count = lines.length;
  // A removed key is stale, not redundant: the header has to say the user must act.
  if (hasRemovedEntries) {
    return `\nConfig health check found ${count} entries to update:\n`;
  }
  return `\nConfig health check found ${count} redundant ${count === 1 ? 'entry' : 'entries'}:\n`;
};

const formatSelfcheckBlock = (warnings: ISelfcheckWarnings): string => {
  if (warnings.lines.length === 0) {
    return '';
  }
  const indentedLines = warnings.lines.map((line) => `  • ${line}\n`).join('');
  return `${formatSelfcheckHeader(warnings)}${indentedLines}`;
};

export const formatRunSummary = (summary: IRunSummary): string => {
  const rows = summary.entries.map((entry) => `${formatSummaryRow(entry)}\n`).join('');
  return `${rows}${formatSelfcheckBlock(summary.selfcheckWarnings)}`;
};

export const formatRunFooter = (wallMs: number, sumMs?: number): string => {
  const comparison = sumMs === undefined ? '' : ` · sum of tools ${formatExecutionTime(sumMs)}`;
  return `\n-------------------------\n\nTotal execution time: ${formatExecutionTime(wallMs)}${comparison}\n`;
};

export const getRunExitCode = (outcomes: IToolOutcome[]): EExitCode => {
  if (outcomes.some((outcome) => outcome.status === 'crashed')) {
    return EExitCode.EXCEPTION;
  }
  if (outcomes.some((outcome) => outcome.status === 'findings')) {
    return EExitCode.ERROR;
  }
  return EExitCode.OK;
};

// `maxLines` is set when the run showed only an excerpt of each tool's output.
export const formatLogsHint = (maxLines?: number): string => {
  const excerpt =
    maxLines === undefined ? '' : `Logs above show up to ${maxLines} lines per tool. `;
  const hint = `${excerpt}Run "qoq logs <tool>" to inspect full output`;

  return `\n${c.gray(hint)}\n`;
};
