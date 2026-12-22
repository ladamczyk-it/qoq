import type { IToolOutcome, TToolName, TToolStatus } from './types.ts';

export interface IAccordionRow {
  tool: TToolName;
  name: string;
  phase: 'pending' | 'running' | TToolStatus;
  outcome?: IToolOutcome;
  progress?: string;
  tail: string[];
}

export interface IAccordionState {
  rows: IAccordionRow[];
  focus: number;
  expanded: TToolName[];
}

export const TAIL_LINES = 20;

// Outdated prints its table header and the root package first, so its start says more than its end.
export const clipOutput = (tool: TToolName, lines: string[], max: number): string[] =>
  tool === 'outdated' ? lines.slice(0, max) : lines.slice(-max);

export type TAccordionAction =
  | {
      type: 'start' | 'finish' | 'progress' | 'output';
      tool: TToolName;
      outcome?: IToolOutcome;
      detail?: string;
      chunk?: string;
    }
  | {
      type: 'key';
      input: string;
      key: { upArrow?: boolean; downArrow?: boolean; return?: boolean };
    };

export const createAccordionState = (
  tools: TToolName[],
  names: Record<TToolName, string>
): IAccordionState => ({
  rows: tools.map((tool) => ({ tool, name: names[tool], phase: 'pending', tail: [] })),
  focus: 0,
  expanded: [],
});

const updateRow = (
  state: IAccordionState,
  tool: TToolName,
  update: (row: IAccordionRow) => IAccordionRow
): IAccordionState => ({
  ...state,
  rows: state.rows.map((row) => (row.tool === tool ? update(row) : row)),
});

const toggle = (state: IAccordionState, index: number): IAccordionState => {
  const tool = state.rows[index]?.tool;
  if (tool === undefined) {
    return state;
  }
  return {
    ...state,
    expanded: state.expanded.includes(tool)
      ? state.expanded.filter((name) => name !== tool)
      : [...state.expanded, tool],
  };
};

const isFailed = (row: IAccordionRow): boolean =>
  row.phase === 'findings' || row.phase === 'crashed';

const openFailed = (state: IAccordionState, only?: TToolName): IAccordionState => ({
  ...state,
  expanded: [
    ...new Set([
      ...state.expanded,
      ...state.rows
        .filter((row) => isFailed(row) && (only === undefined || row.tool === only))
        .map((row) => row.tool),
    ]),
  ],
});

const reduceKey = (
  state: IAccordionState,
  { input, key }: Extract<TAccordionAction, { type: 'key' }>
): IAccordionState => {
  const last = state.rows.length - 1;
  if (key.upArrow) {
    return { ...state, focus: Math.max(0, state.focus - 1) };
  }
  if (key.downArrow) {
    return { ...state, focus: Math.min(last, state.focus + 1) };
  }
  if (key.return || input === ' ') {
    return toggle(state, state.focus);
  }
  if (/^[1-9]$/.test(input)) {
    return toggle(state, Number(input) - 1);
  }
  return input === 'a' ? openFailed(state) : state;
};

const toLines = (chunk: string): string[] =>
  chunk
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.slice(line.lastIndexOf('\r') + 1));

export const reduceAccordion = (
  state: IAccordionState,
  action: TAccordionAction
): IAccordionState => {
  switch (action.type) {
    case 'key':
      return reduceKey(state, action);
    case 'start':
      return updateRow(state, action.tool, (row) => ({ ...row, phase: 'running' }));
    case 'progress':
      return updateRow(state, action.tool, (row) =>
        action.detail === undefined ? row : { ...row, progress: action.detail }
      );
    case 'finish': {
      const { outcome } = action;
      if (outcome === undefined) {
        return state;
      }
      return openFailed(
        updateRow(state, action.tool, ({ tool, name, tail }) => ({
          tool,
          name,
          tail,
          phase: outcome.status,
          outcome,
        })),
        action.tool
      );
    }
    case 'output':
      return updateRow(state, action.tool, (row) => ({
        ...row,
        tail: clipOutput(row.tool, [...row.tail, ...toLines(action.chunk ?? '')], TAIL_LINES),
      }));
    default:
      return state;
  }
};
