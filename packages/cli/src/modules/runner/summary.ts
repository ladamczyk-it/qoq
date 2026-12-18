import { EExitCode } from '@ladamczyk/qoq-utils';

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

export const formatSummaryRow = ({ name, outcome }: IRunSummaryEntry): string =>
  `${STATUS_ICONS[outcome.status]} ${name} — ${describeOutcome(outcome)} (${formatExecutionTime(outcome.durationMs)})`;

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

const formatExcerpt = ({ status }: IToolOutcome, lines: string[] = []): string =>
  status === 'findings' || status === 'crashed'
    ? lines.map((line) => `    ${line}\n`).join('')
    : '';

export const formatRunSummary = (
  summary: IRunSummary,
  excerpts: Partial<Record<string, string[]>> = {}
): string => {
  const rows = summary.entries
    .map(
      (entry) => `${formatSummaryRow(entry)}\n${formatExcerpt(entry.outcome, excerpts[entry.name])}`
    )
    .join('');
  return `${rows}${formatSelfcheckBlock(summary.selfcheckWarnings)}`;
};

export const formatRunFooter = (wallMs: number, sumMs?: number): string => {
  const comparison =
    sumMs === undefined
      ? ''
      : ` · sum of tools ${formatExecutionTime(sumMs)} · saved ${formatExecutionTime(Math.max(0, sumMs - wallMs))}`;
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

export const formatLogsHint = (): string => 'Run "qoq logs <tool>" to inspect full output\n';
