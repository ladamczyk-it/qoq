import { createAccordionState, reduceAccordion } from './accordionState.ts';
import { createAccordionElement } from './accordionView.ts';
import { formatRunFooter, formatRunSummary } from './summary.ts';

import type { IAccordionState, TAccordionAction } from './accordionState.ts';
import type { IRunReporter, TToolName } from './types.ts';

interface IInkReporterArgs {
  tools: TToolName[];
  names: Record<TToolName, string>;
  stdout: NodeJS.WriteStream;
  stdin: NodeJS.ReadStream;
  onAbort: () => void;
}

const EXCERPT_LINES = 10;

// Ink can only redraw lines still on screen, so a taller frame leaves its top in the scrollback.
const fitToHeight = (state: IAccordionState, height: number | undefined): IAccordionState => {
  if (height === undefined) {
    return state;
  }
  const open = state.rows.filter(({ tool }) => state.expanded.includes(tool));
  // An empty tail is drawn as one "no output" line.
  const needs = open.map(({ tail }) => Math.max(1, tail.length)).toSorted((a, b) => a - b);
  let spare = height - 1 - state.rows.length - 1;
  let cap = Infinity;
  for (const [index, need] of needs.entries()) {
    const share = Math.max(1, Math.floor(spare / (needs.length - index)));
    if (need > share) {
      cap = share;
      break;
    }
    spare -= need;
  }
  return {
    ...state,
    rows: state.rows.map((row) =>
      open.includes(row) && row.tail.length > 0 ? { ...row, tail: row.tail.slice(-cap) } : row
    ),
  };
};

export const createInkReporter = async ({
  tools,
  names,
  stdout,
  stdin,
  onAbort,
}: IInkReporterArgs): Promise<IRunReporter & { unmount(): void }> => {
  const [react, ink] = await Promise.all([import('react'), import('ink')]);
  let state = createAccordionState(tools, names);
  let isMounted = true;
  let isLastView = false;

  const Accordion = () => {
    ink.useInput((input, key) => {
      if (key.ctrl && input === 'c') {
        onAbort();
        return;
      }
      dispatch({ type: 'key', input, key });
    });
    return isLastView ? null : createAccordionElement(react, ink, fitToHeight(state, stdout.rows));
  };
  const instance = ink.render(react.createElement(Accordion), {
    stdout,
    stdin,
    exitOnCtrlC: false,
    patchConsole: false,
  });

  const dispatch = (action: TAccordionAction): void => {
    // Rendering again after unmount would mount the input hook and re-enter raw mode.
    if (!isMounted) {
      return;
    }
    state = reduceAccordion(state, action);
    instance.rerender(react.createElement(Accordion));
  };

  const unmount = (): void => {
    isMounted = false;
    instance.unmount();
  };

  return {
    onToolStart: (tool) => dispatch({ type: 'start', tool }),
    onToolProgress: (tool, detail) => dispatch({ type: 'progress', tool, detail }),
    onToolOutput: (tool, _stream, chunk) => dispatch({ type: 'output', tool, chunk }),
    onToolFinish: (tool, outcome) => dispatch({ type: 'finish', tool, outcome }),
    finish: (summary, wallMs) => {
      // The last view is scrollable, so it opens every row in full. Ink would redraw a frame taller
      // than the window once more while unmounting and copy its top into the scrollback, so Ink
      // draws nothing here and the view is written once, after the unmount.
      const lastView = ink.renderToString(
        createAccordionElement(react, ink, {
          ...state,
          expanded: state.rows.map(({ tool }) => tool),
        }),
        { columns: stdout.columns }
      );
      isLastView = true;
      instance.rerender(react.createElement(Accordion));
      unmount();
      stdout.write(`${lastView}\n`);
      const sumMs = summary.entries.reduce((sum, { outcome }) => sum + outcome.durationMs, 0);
      const excerpts = Object.fromEntries(
        state.rows.map(({ name, tail }) => [name, tail.slice(-EXCERPT_LINES)])
      );
      stdout.write(formatRunSummary(summary, excerpts));
      stdout.write(formatRunFooter(wallMs, sumMs));
      return Promise.resolve();
    },
    unmount,
  };
};
