import { PassThrough, Writable } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createInkReporter } from './inkReporter.ts';

import type { IToolOutcome, TToolName } from './types.ts';

const names = { knip: 'Knip', prettier: 'Prettier' } as Record<TToolName, string>;

const done: IToolOutcome = { status: 'done', durationMs: 1200, suggestedSkills: [] };
const crashed: IToolOutcome = {
  status: 'crashed',
  durationMs: 2800,
  reason: 'bad',
  suggestedSkills: [],
};

let unmountReporter: (() => void) | undefined;

const mount = async () => {
  // Each write remembers whether the terminal was still in raw mode when it landed.
  const writes: { text: string; isRaw: boolean }[] = [];
  let isRaw = false;
  const stdout = Object.assign(
    new Writable({
      write(chunk: Buffer, _encoding, callback) {
        writes.push({ text: stripVTControlCharacters(chunk.toString()), isRaw });
        callback();
      },
    }),
    { columns: 100, rows: 40, isTTY: true }
  );
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: vi.fn((mode: boolean) => {
      isRaw = mode;
      return stdin;
    }),
    ref: () => stdin,
    unref: () => stdin,
  });
  const onAbort = vi.fn<() => void>();
  const reporter = await createInkReporter({
    // Knip is the second row, so its number key is 2.
    tools: ['prettier', 'knip'],
    names,
    stdout: stdout as unknown as NodeJS.WriteStream,
    stdin: stdin as unknown as NodeJS.ReadStream,
    onAbort,
  });
  unmountReporter = () => reporter.unmount();

  return {
    reporter,
    stdin,
    onAbort,
    writes,
    frame: () =>
      (writes.findLast(({ text }) => text.trim() !== '')?.text ?? '')
        .split('\n')
        .map((line) => line.trimEnd()),
  };
};

describe('createInkReporter', () => {
  // Ink reads these once, when the reporter first imports it. In CI it would hold every frame back
  // until unmount, and these cases read live ones.
  beforeAll(() => {
    vi.stubEnv('CI', 'false');
    vi.stubEnv('CONTINUOUS_INTEGRATION', 'false');
  });

  afterEach(() => {
    unmountReporter?.();
    unmountReporter = undefined;
    vi.restoreAllMocks();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('should render tool events live', async () => {
    const { reporter, frame } = await mount();

    reporter.onToolStart('knip');
    await vi.waitFor(() => expect(frame()[1]).toBe(' [2] ⠋ Knip  running…'));

    reporter.onToolFinish('knip', done);
    await vi.waitFor(() => expect(frame()[1]).toBe(' [2] ✔ Knip  done (1.2s)'));
  });

  it('should expand a row from the keyboard', async () => {
    const { reporter, stdin, frame } = await mount();

    reporter.onToolOutput('knip', 'stdout', 'boom\n');
    stdin.write('2');

    await vi.waitFor(() =>
      expect(frame().slice(0, 3)).toStrictEqual(['›[1] · Prettier', ' [2] · Knip', '    boom'])
    );
  });

  it('should call onAbort on ctrl+c', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const { reporter, stdin, onAbort, frame } = await mount();

    stdin.write('c');
    stdin.write('\u0003');
    await vi.waitFor(() => expect(onAbort).toHaveBeenCalledTimes(1));

    // The view stays up: unmounting is the caller's decision.
    reporter.onToolStart('knip');
    await vi.waitFor(() => expect(frame()[1]).toBe(' [2] ⠋ Knip  running…'));
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
  });

  it('should unmount before printing the summary', async () => {
    const { reporter, stdin, writes } = await mount();
    expect(stdin.setRawMode).toHaveBeenLastCalledWith(true);
    reporter.onToolFinish('knip', crashed);

    await reporter.finish(
      {
        entries: [
          { name: 'Knip', outcome: crashed },
          { name: 'Prettier', outcome: done },
        ],
        selfcheckWarnings: { lines: [], hasRemovedEntries: false },
      },
      3000
    );

    const printed = writes.slice(writes.findIndex(({ text }) => text.includes('💥 Knip —')));
    expect(stdin.setRawMode).toHaveBeenLastCalledWith(false);
    expect(printed.map(({ isRaw }) => isRaw)).not.toContain(true);
    expect(printed.map(({ text }) => text).join('')).toBe(
      '💥 Knip — crashed: bad (2.8s)\n' +
        '✔ Prettier — done (1.2s)\n' +
        '\n-------------------------\n\n' +
        'Total execution time: 3.0s · sum of tools 4.0s · saved 1.0s\n'
    );
  });

  it('should print the last 10 lines of each failing tool', async () => {
    const { reporter, writes } = await mount();
    const lines = Array.from({ length: 15 }, (_, index) => `line ${index + 1}`);
    reporter.onToolOutput('knip', 'stderr', `${lines.join('\n')}\n`);
    reporter.onToolFinish('knip', crashed);
    reporter.onToolOutput('prettier', 'stdout', 'all formatted\n');
    reporter.onToolFinish('prettier', done);

    await reporter.finish(
      {
        entries: [
          { name: 'Knip', outcome: crashed },
          { name: 'Prettier', outcome: done },
        ],
        selfcheckWarnings: { lines: [], hasRemovedEntries: false },
      },
      3000
    );

    const summary = writes.find(({ text }) => text.startsWith('💥 Knip —'))?.text;
    expect(summary).toBe(
      '💥 Knip — crashed: bad (2.8s)\n' +
        '    line 6\n    line 7\n    line 8\n    line 9\n    line 10\n' +
        '    line 11\n    line 12\n    line 13\n    line 14\n    line 15\n' +
        '✔ Prettier — done (1.2s)\n'
    );
  });

  it('should expand the focused row with the arrow and enter keys', async () => {
    const { reporter, stdin, frame } = await mount();

    reporter.onToolOutput('knip', 'stdout', 'boom\n');
    stdin.write('\u001B[B');
    stdin.write('\r');

    await vi.waitFor(() =>
      expect(frame().slice(0, 3)).toStrictEqual([' [1] · Prettier', '›[2] · Knip', '    boom'])
    );
  });

  it('should show the progress of a running tool', async () => {
    const { reporter, frame } = await mount();

    reporter.onToolStart('knip');
    reporter.onToolProgress('knip', 'Processing: a.ts');

    await vi.waitFor(() => expect(frame()[1]).toBe(' [2] ⠋ Knip  running… Processing: a.ts'));
  });

  it('should ignore events and further unmounts once unmounted', async () => {
    const { reporter, stdin, writes } = await mount();
    reporter.unmount();
    const writesAtUnmount = writes.length;

    reporter.onToolStart('knip');
    reporter.onToolProgress('knip', 'Processing: a.ts');
    reporter.onToolOutput('knip', 'stderr', 'boom\n');
    reporter.onToolFinish('knip', crashed);
    reporter.unmount();

    expect(writes).toHaveLength(writesAtUnmount);
    // A late render would mount the input hook again and put the terminal back in raw mode.
    expect(stdin.setRawMode.mock.calls).toStrictEqual([[true], [false]]);
  });
});
