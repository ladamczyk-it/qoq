import { colorizeByOutcome, formatRowDuration, STATUS_ICONS } from './summary.ts';

import type { IAccordionRow, IAccordionState } from './accordionState.ts';

const ICONS = { pending: '·', running: '⠋' };

const iconOf = ({ phase }: IAccordionRow): string =>
  phase === 'pending' || phase === 'running' ? ICONS[phase] : STATUS_ICONS[phase];

const firstLine = (text = ''): string => text.split('\n')[0] ?? '';

const detailOf = ({ phase, progress, outcome }: IAccordionRow): string => {
  if (phase === 'pending') {
    return '';
  }
  if (phase === 'running') {
    return progress === undefined ? 'running…' : `running… ${progress}`;
  }
  if (phase === 'crashed' || phase === 'skipped') {
    return `${phase}: ${firstLine(outcome?.reason)}`;
  }
  return outcome?.metric ?? phase;
};

const labelOf = (row: IAccordionRow): string => {
  const { phase, name, outcome } = row;
  const label = `${iconOf(row)} ${name}  ${detailOf(row)}`.trimEnd();

  if (outcome === undefined) {
    return label;
  }
  const colored = colorizeByOutcome(outcome, label);

  return phase === 'done' || phase === 'findings'
    ? `${colored} ${formatRowDuration(outcome)}`
    : colored;
};

const tailOf = ({ phase, tail }: IAccordionRow): string[] => {
  if (tail.length > 0) {
    return tail;
  }
  return [phase === 'pending' || phase === 'running' ? 'no output yet' : 'no output'];
};

const KEY_HELP = '↑↓ select · enter/space/1-9 toggle · a expand failed · ctrl+c abort';

export const createAccordionElement = (
  react: typeof import('react'),
  ink: typeof import('ink'),
  state: IAccordionState
): import('react').ReactElement => {
  const text = (key: string, content: string, props: object = {}) =>
    react.createElement(ink.Text, { key, wrap: 'truncate', ...props }, content);
  const lines = state.rows.flatMap((row, index) => {
    const marker = index === state.focus ? '›' : ' ';
    const key = index < 9 ? `[${index + 1}]` : '   ';
    return [
      text(row.tool, `${marker}${key} ${labelOf(row)}`),
      ...(state.expanded.includes(row.tool)
        ? tailOf(row).map((line, tailIndex) => text(`${row.tool}-${tailIndex}`, `    ${line}`))
        : []),
    ];
  });
  return react.createElement(
    ink.Box,
    { flexDirection: 'column' },
    ...lines,
    text('help', KEY_HELP, { dimColor: true })
  );
};
