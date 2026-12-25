import { describe, expect, it } from 'vitest';

import { createAccordionState, reduceAccordion, TAIL_LINES } from './accordionState.ts';
import { TOOL_NAMES } from './toolRegistry.ts';

import type { IAccordionState, TAccordionAction } from './accordionState.ts';
import type { IToolOutcome, TToolName } from './types.ts';

const names = Object.fromEntries(TOOL_NAMES.map((tool) => [tool, tool.toUpperCase()])) as Record<
  TToolName,
  string
>;

const outcome = (status: IToolOutcome['status']): IToolOutcome => ({
  status,
  durationMs: 5,
  suggestedSkills: [],
});

const run = (state: IAccordionState, ...actions: TAccordionAction[]): IAccordionState =>
  actions.reduce(reduceAccordion, state);

const press = (
  input: string,
  key: { upArrow?: boolean; downArrow?: boolean; return?: boolean } = {}
) => ({ type: 'key', input, key }) satisfies TAccordionAction;
const down = press('', { downArrow: true });
const up = press('', { upArrow: true });

const full = () => createAccordionState(TOOL_NAMES, names);

describe('createAccordionState', () => {
  it('should start with every tool pending', () => {
    const state = full();

    expect(state.rows.map((row) => row.tool)).toStrictEqual(TOOL_NAMES);
    expect(state.rows).toHaveLength(11);
    expect(state.rows.every((row) => row.phase === 'pending')).toBe(true);
    expect(state.rows.every((row) => row.tail.length === 0)).toBe(true);
    expect(state.rows[0]?.name).toBe('KNIP');
    expect(state.focus).toBe(0);
    expect(state.expanded).toStrictEqual([]);

    const small = createAccordionState(['knip', 'lint'], names);
    expect(small.rows.map((row) => row.tool)).toStrictEqual(['knip', 'lint']);
    expect(small.rows.every((row) => row.phase === 'pending')).toBe(true);
  });
});

describe('tool lifecycle', () => {
  it('should track a tool from start to finish', () => {
    const started = run(
      full(),
      { type: 'start', tool: 'lint' },
      { type: 'progress', tool: 'lint', detail: '3/9' }
    );
    const eslintRow = (state: IAccordionState) => state.rows.find((row) => row.tool === 'lint');

    expect(eslintRow(started)).toMatchObject({ phase: 'running', progress: '3/9' });

    const findings = outcome('findings');
    const finished = run(started, { type: 'finish', tool: 'lint', outcome: findings });

    expect(eslintRow(finished)).toMatchObject({ phase: 'findings', outcome: findings });
    expect(eslintRow(finished)).not.toHaveProperty('progress');
  });

  it('should not mutate the state it was given', () => {
    const before = full();
    const snapshot = structuredClone(before);

    run(
      before,
      { type: 'start', tool: 'knip' },
      { type: 'output', tool: 'knip', chunk: 'x\n' },
      down,
      press('1')
    );

    expect(before).toStrictEqual(snapshot);
  });
});

describe('focus keys', () => {
  it('should move focus within the rows', () => {
    expect(run(full(), down, down, up).focus).toBe(1);
    expect(run(full(), up).focus).toBe(0);

    const atEight = run(full(), ...Array.from({ length: 8 }, () => down));
    expect(atEight.focus).toBe(8);
    expect(run(atEight, down, down).focus).toBe(10);
    expect(run(atEight, down, down, down).focus).toBe(10);
  });

  it('should toggle the focused row', () => {
    const onThird = run(full(), down, down);

    const opened = run(onThird, press('', { return: true }));
    expect(opened.expanded).toStrictEqual(['lint']);
    expect(run(opened, press('', { return: true })).expanded).toStrictEqual([]);
    expect(run(onThird, press(' ')).expanded).toStrictEqual(['lint']);
    expect(run(run(onThird, press(' ')), press(' ')).expanded).toStrictEqual([]);
  });

  it('should toggle a row by number', () => {
    expect(run(full(), press('5')).expanded).toStrictEqual(['jscpd']);
    expect(run(full(), press('0')).expanded).toStrictEqual([]);
    expect(run(full(), press('9')).expanded).toStrictEqual(['outdated']);
  });
});

describe('expand all', () => {
  it('should expand every failed tool', () => {
    const state = run(
      full(),
      { type: 'finish', tool: 'lint', outcome: outcome('findings') },
      { type: 'finish', tool: 'structurelint', outcome: outcome('crashed') },
      { type: 'finish', tool: 'outdated', outcome: outcome('done') },
      press('a')
    );

    expect([...state.expanded].sort()).toStrictEqual(['lint', 'structurelint']);
  });

  it('should keep rows that were already open and add no duplicates', () => {
    const state = run(
      full(),
      { type: 'finish', tool: 'lint', outcome: outcome('findings') },
      { type: 'finish', tool: 'structurelint', outcome: outcome('crashed') },
      { type: 'finish', tool: 'outdated', outcome: outcome('done') },
      press('9'),
      press('3'),
      press('a')
    );

    expect([...state.expanded].sort()).toStrictEqual(['lint', 'outdated', 'structurelint']);
  });
});

describe('failed rows', () => {
  const finish = (tool: TToolName, status: IToolOutcome['status']): TAccordionAction => ({
    type: 'finish',
    tool,
    outcome: outcome(status),
  });

  it('should open a failed row when it finishes', () => {
    expect(run(full(), finish('lint', 'findings')).expanded).toStrictEqual(['lint']);
    expect(run(full(), finish('knip', 'crashed')).expanded).toStrictEqual(['knip']);
    expect(run(full(), finish('knip', 'done')).expanded).toStrictEqual([]);
    expect(run(full(), finish('knip', 'skipped')).expanded).toStrictEqual([]);
  });

  it('should keep focus and an open row when a tool fails', () => {
    const state = run(full(), down, press('2'), finish('format', 'findings'));

    expect(state.expanded).toStrictEqual(['format']);
    expect(state.focus).toBe(1);
  });

  it('should leave a failed row closed once the user closes it', () => {
    const state = run(
      full(),
      finish('lint', 'findings'),
      press('3'),
      finish('knip', 'findings'),
      finish('outdated', 'done')
    );

    expect(state.expanded).toStrictEqual(['knip']);
    expect(run(state, press('a')).expanded).toStrictEqual(['knip', 'lint']);
  });
});

describe('output', () => {
  const tailOf = (state: IAccordionState) => state.rows[0]?.tail;

  it('should keep a bounded tail without carriage-return overwrites', () => {
    expect(tailOf(run(full(), { type: 'output', tool: 'knip', chunk: 'a\nb\rB\n' }))).toStrictEqual(
      ['a', 'B']
    );

    const lines = Array.from({ length: 25 }, (_, index) => `line ${index + 1}`);
    const state = run(full(), { type: 'output', tool: 'knip', chunk: `${lines.join('\n')}\n` });

    expect(tailOf(state)).toStrictEqual(lines.slice(-TAIL_LINES));
    expect(tailOf(state)).toHaveLength(20);
  });

  it("should keep the first lines of outdated's output", () => {
    const lines = Array.from({ length: 25 }, (_, index) => `line ${index + 1}`);
    const state = run(
      full(),
      { type: 'output', tool: 'outdated', chunk: `${lines.slice(0, 15).join('\n')}\n` },
      { type: 'output', tool: 'outdated', chunk: `${lines.slice(15).join('\n')}\n` }
    );

    expect(state.rows.find((row) => row.tool === 'outdated')?.tail).toStrictEqual(
      lines.slice(0, TAIL_LINES)
    );
  });

  it('should keep the text after the last carriage return', () => {
    const state = run(full(), { type: 'output', tool: 'knip', chunk: 'a\rb\rc\n' });

    expect(tailOf(state)).toStrictEqual(['c']);
  });

  it('should append later chunks and keep the tail once the tool finishes', () => {
    const state = run(
      full(),
      { type: 'output', tool: 'knip', chunk: 'one\n' },
      { type: 'output', tool: 'knip', chunk: 'two\n' },
      { type: 'finish', tool: 'knip', outcome: outcome('findings') }
    );

    expect(tailOf(state)).toStrictEqual(['one', 'two']);
  });
});
