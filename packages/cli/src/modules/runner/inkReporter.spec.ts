import { PassThrough, Writable } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createInkReporter } from './inkReporter.ts';

import type { IToolOutcome, TToolName } from './types.ts';

const names = {
  knip: 'Knip',
  format: 'Format',
  lint: 'ESLint',
  jscpd: 'JSCPD',
  stylelint: 'Stylelint',
  structurelint: 'Structurelint',
  skillslint: 'Skillslint',
} as Record<TToolName, string>;

const findings: IToolOutcome = { status: 'findings', durationMs: 100, suggestedSkills: [] };

const done: IToolOutcome = { status: 'done', durationMs: 1200, suggestedSkills: [] };
const crashed: IToolOutcome = {
  status: 'crashed',
  durationMs: 2800,
  reason: 'bad',
  suggestedSkills: [],
};

let unmountReporter: (() => void) | undefined;

const mount = async ({
  tools = ['format', 'knip'],
  rows = 40,
}: { tools?: TToolName[]; rows?: number } = {}) => {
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
    { columns: 100, rows, isTTY: true }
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
    tools,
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
    stdoutRows: () => stdout.rows,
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
      expect(frame().slice(0, 3)).toStrictEqual(['›[1] · Format', ' [2] · Knip', '    boom'])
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
          { name: 'Format', outcome: done },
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
        '✔ Format — done (1.2s)\n' +
        '\n-------------------------\n\n' +
        'Total execution time: 3.0s · sum of tools 4.0s\n'
    );
  });

  const crashedKnipRun = async () => {
    const mounted = await mount();
    const lines = Array.from({ length: 15 }, (_, index) => `line ${index + 1}`);
    mounted.reporter.onToolOutput('knip', 'stderr', `${lines.join('\n')}\n`);
    mounted.reporter.onToolFinish('knip', crashed);
    mounted.reporter.onToolOutput('format', 'stdout', 'all formatted\n');
    mounted.reporter.onToolFinish('format', done);
    await mounted.reporter.finish(
      {
        entries: [
          { name: 'Knip', outcome: crashed },
          { name: 'Format', outcome: done },
        ],
        selfcheckWarnings: { lines: [], hasRemovedEntries: false },
      },
      3000
    );
    return { ...mounted, lines };
  };

  it("should print a failing tool's output once", async () => {
    const { writes, lines } = await crashedKnipRun();

    const summaryAt = writes.findIndex(({ text }) => text.startsWith('💥 Knip —'));
    const lastViewAt = writes.slice(0, summaryAt).findLastIndex(({ text }) => text.trim() !== '');
    const printed = writes
      .slice(lastViewAt)
      .flatMap(({ text }) => text.split('\n'))
      .map((line) => line.trim());
    for (const line of lines) {
      expect(printed.filter((printedLine) => printedLine === line)).toHaveLength(1);
    }
  });

  it('should print the summary without excerpts', async () => {
    const { writes } = await crashedKnipRun();

    expect(writes.find(({ text }) => text.startsWith('💥 Knip —'))?.text).toBe(
      '💥 Knip — crashed: bad (2.8s)\n✔ Format — done (1.2s)\n'
    );
  });

  it('should expand the focused row with the arrow and enter keys', async () => {
    const { reporter, stdin, frame } = await mount();

    reporter.onToolOutput('knip', 'stdout', 'boom\n');
    stdin.write('\u001B[B');
    stdin.write('\r');

    await vi.waitFor(() =>
      expect(frame().slice(0, 3)).toStrictEqual([' [1] · Format', '›[2] · Knip', '    boom'])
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

  it('should fit the open rows into the terminal height', async () => {
    const { reporter, frame } = await mount({
      rows: 24,
      tools: ['format', 'knip', 'lint', 'jscpd', 'stylelint', 'structurelint', 'skillslint'],
    });
    for (const tool of ['knip', 'lint', 'jscpd'] as const) {
      const lines = Array.from({ length: 25 }, (_, index) => `${tool} ${index + 1}`);
      reporter.onToolOutput(tool, 'stdout', `${lines.join('\n')}\n`);
      reporter.onToolFinish(tool, findings);
    }

    await vi.waitFor(() => expect(frame().join('\n')).toContain('jscpd 25'));
    // Ink ends every frame with a newline, which is no line of its own.
    const lines = frame().slice(0, -1);
    expect(lines.length).toBeLessThanOrEqual(23);
    expect(lines.filter((line) => /\[\d\]/.test(line))).toHaveLength(7);
    expect(lines.at(-1)).toContain('ctrl+c abort');
    expect(lines.filter((line) => line.startsWith('    knip '))).toStrictEqual([
      '    knip 21',
      '    knip 22',
      '    knip 23',
      '    knip 24',
      '    knip 25',
    ]);
  });

  it("should cut outdated's output from the end when the terminal is short", async () => {
    const { reporter, stdin, frame } = await mount({ rows: 8, tools: ['format', 'outdated'] });
    const lines = Array.from({ length: 10 }, (_, index) => `o${index + 1}`);
    reporter.onToolOutput('outdated', 'stdout', `${lines.join('\n')}\n`);
    stdin.write('2');

    // 7 lines allowed: 2 headings and the help leave 4 for the output.
    await vi.waitFor(() =>
      expect(frame().filter((line) => line.startsWith('    o'))).toStrictEqual([
        '    o1',
        '    o2',
        '    o3',
        '    o4',
      ])
    );
  });

  it("should give a short row's spare lines to the others", async () => {
    const { reporter, frame } = await mount({ rows: 14 });
    reporter.onToolOutput('format', 'stdout', 'p1\np2\n');
    reporter.onToolFinish('format', findings);
    const long = Array.from({ length: 20 }, (_, index) => `k${index + 1}`);
    reporter.onToolOutput('knip', 'stdout', `${long.join('\n')}\n`);
    reporter.onToolFinish('knip', findings);

    // 13 lines allowed: 2 headings and the help leave 10 for tails.
    await vi.waitFor(() => expect(frame().join('\n')).toContain('k20'));
    expect(frame().filter((line) => line.startsWith('    p'))).toHaveLength(2);
    expect(frame().filter((line) => line.startsWith('    k'))).toHaveLength(8);
  });
});

describe('createInkReporter last view', () => {
  beforeAll(() => {
    vi.stubEnv('CI', 'false');
    vi.stubEnv('CONTINUOUS_INTEGRATION', 'false');
  });

  afterEach(() => {
    unmountReporter?.();
    unmountReporter = undefined;
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  const summaryOf = (entries: { name: string; outcome: IToolOutcome }[]) => ({
    entries,
    selfcheckWarnings: { lines: [], hasRemovedEntries: false },
  });

  it('should open every row in the last view', async () => {
    const { reporter, writes, frame } = await mount({ tools: ['format', 'knip', 'lint'] });
    reporter.onToolOutput('format', 'stdout', 'p1\n');
    reporter.onToolFinish('format', done);
    reporter.onToolOutput('knip', 'stdout', 'k1\n');
    reporter.onToolFinish('knip', done);
    reporter.onToolFinish('lint', done);
    await vi.waitFor(() => expect(frame().join('\n')).toContain('✔ ESLint'));

    await reporter.finish(
      summaryOf([
        { name: 'Format', outcome: done },
        { name: 'Knip', outcome: done },
        { name: 'ESLint', outcome: done },
      ]),
      3000
    );

    const summaryAt = writes.findIndex(({ text }) => text.startsWith('✔ Format —'));
    const last = writes
      .slice(0, summaryAt)
      .findLast(({ text }) => text.trim() !== '')
      ?.text.split('\n')
      .map((line) => line.trimEnd());
    expect(last?.slice(0, 6)).toStrictEqual([
      '›[1] ✔ Format  done (1.2s)',
      '    p1',
      ' [2] ✔ Knip  done (1.2s)',
      '    k1',
      ' [3] ✔ ESLint  done (1.2s)',
      '    no output',
    ]);
  });

  it('should not fit the last view into the terminal height', async () => {
    const { reporter, writes, frame, stdoutRows } = await mount({
      rows: 24,
      tools: ['format', 'knip', 'lint'],
    });
    for (const tool of ['format', 'knip', 'lint'] as const) {
      const lines = Array.from({ length: 20 }, (_, index) => `${tool} ${index + 1}`);
      reporter.onToolOutput(tool, 'stdout', `${lines.join('\n')}\n`);
      reporter.onToolFinish(tool, findings);
    }
    await vi.waitFor(() => expect(frame().join('\n')).toContain('lint 20'));
    expect(frame().slice(0, -1).length).toBeLessThanOrEqual(23);

    await reporter.finish(
      summaryOf([
        { name: 'Format', outcome: findings },
        { name: 'Knip', outcome: findings },
        { name: 'ESLint', outcome: findings },
      ]),
      3000
    );

    expect(stdoutRows()).toBe(24);
    const summaryAt = writes.findIndex(({ text }) => text.startsWith('✖ Format —'));
    const last = writes.slice(0, summaryAt).findLast(({ text }) => text.trim() !== '')?.text;
    for (const tool of ['format', 'knip', 'lint']) {
      for (let line = 1; line <= 20; line += 1) {
        expect(last).toContain(`    ${tool} ${line}\n`);
      }
    }
  });

  it('should leave the rows closed when the run is aborted', async () => {
    const { reporter, writes, frame } = await mount();
    reporter.onToolOutput('knip', 'stdout', 'secret\n');
    reporter.onToolFinish('knip', done);
    await vi.waitFor(() => expect(frame().join('\n')).toContain('✔ Knip'));

    reporter.unmount();

    expect(writes.map(({ text }) => text).join('')).not.toContain('secret');
  });
});
