import { createAccordionState, reduceAccordion } from './accordionState.ts';
import { createAccordionElement } from './accordionView.ts';
import { formatRunFooter, formatRunSummary } from './summary.ts';

import type { TAccordionAction } from './accordionState.ts';
import type { IRunReporter, TToolName } from './types.ts';

interface IInkReporterArgs {
  tools: TToolName[];
  names: Record<TToolName, string>;
  stdout: NodeJS.WriteStream;
  stdin: NodeJS.ReadStream;
  onAbort: () => void;
}

const EXCERPT_LINES = 10;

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

  const Accordion = () => {
    ink.useInput((input, key) => {
      if (key.ctrl && input === 'c') {
        onAbort();
        return;
      }
      dispatch({ type: 'key', input, key });
    });
    return createAccordionElement(react, ink, state);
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
      unmount();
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
