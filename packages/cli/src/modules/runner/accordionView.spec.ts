import { PassThrough, Writable } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';

import * as ink from 'ink';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { createAccordionState, reduceAccordion } from './accordionState.ts';
import { createAccordionElement } from './accordionView.ts';
import { TOOL_NAMES } from './toolRegistry.ts';

import type { IAccordionState } from './accordionState.ts';
import type { IToolOutcome, TToolName } from './types.ts';

const names = Object.fromEntries(
  TOOL_NAMES.map((tool) => [tool, tool[0]?.toUpperCase() + tool.slice(1)])
) as Record<TToolName, string>;

const outcome = (
  status: IToolOutcome['status'],
  extra: Partial<IToolOutcome> = {}
): IToolOutcome => ({
  status,
  durationMs: 1200,
  suggestedSkills: [],
  ...extra,
});

const fresh = () => createAccordionState(TOOL_NAMES, names);

const renderFrame = (state: IAccordionState): string[] => {
  const frames: string[] = [];
  const stdout = Object.assign(
    new Writable({
      write(chunk: Buffer, _encoding, done) {
        frames.push(chunk.toString());
        done();
      },
    }),
    { columns: 100, isTTY: true }
  );
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: () => stdin,
    ref: () => stdin,
    unref: () => stdin,
  });
  const instance = ink.render(createAccordionElement(React, ink, state), {
    stdout: stdout as unknown as NodeJS.WriteStream,
    stdin: stdin as unknown as NodeJS.ReadStream,
    patchConsole: false,
  });
  // Unmounting flushes the throttled frame, so the last write is complete with or without CI.
  instance.unmount();
  const last = frames
    .map((frame) => stripVTControlCharacters(frame))
    .findLast((text) => text !== '');
  return (last ?? '').split('\n').map((line) => line.trimEnd());
};

describe('createAccordionElement', () => {
  it('should render one collapsed row per tool', () => {
    const lines = renderFrame(fresh());

    expect(lines.slice(0, 11)).toStrictEqual([
      '›[1] · Knip',
      ' [2] · Prettier',
      ' [3] · Jscpd',
      ' [4] · Eslint',
      ' [5] · Stylelint',
      ' [6] · Structurelint',
      ' [7] · Skillslint',
      ' [8] · Justify-disable',
      ' [9] · Outdated',
      '     · Check-engine',
      '     · Check-target',
    ]);
  });

  it("should render a finished row's metric and duration", () => {
    const state = reduceAccordion(fresh(), {
      type: 'finish',
      tool: 'eslint',
      outcome: outcome('findings', { metric: '2 errors, 0 warnings' }),
    });

    expect(renderFrame(state)).toContain(' [4] ✖ Eslint  2 errors, 0 warnings (1.2s)');
  });

  it('should render a running row with its progress', () => {
    const state = [
      { type: 'start', tool: 'knip' },
      { type: 'progress', tool: 'knip', detail: 'Processing: a.ts' },
    ].reduce(
      (acc, action) => reduceAccordion(acc, action as Parameters<typeof reduceAccordion>[1]),
      fresh()
    );

    expect(renderFrame(state)[0]).toBe('›[1] ⠋ Knip  running… Processing: a.ts');
  });

  it('should tail an expanded row in place', () => {
    const collapsed = renderFrame(fresh());
    const state = {
      ...fresh(),
      expanded: ['eslint' as const],
      rows: fresh().rows.map((row) => (row.tool === 'eslint' ? { ...row, tail: ['x', 'y'] } : row)),
    };
    const lines = renderFrame(state);

    expect(lines.slice(3, 6)).toStrictEqual([collapsed[3], '    x', '    y']);
    expect([...lines.slice(0, 4), ...lines.slice(6, 13)]).toStrictEqual(collapsed.slice(0, 11));
  });

  it('should say when a finished tool printed nothing', () => {
    const finished = reduceAccordion(fresh(), {
      type: 'finish',
      tool: 'knip',
      outcome: outcome('done', { metric: '0 issues' }),
    });
    const lines = renderFrame({ ...finished, expanded: ['knip'] });
    const withTail = renderFrame({
      ...finished,
      expanded: ['knip'],
      rows: finished.rows.map((row) => (row.tool === 'knip' ? { ...row, tail: ['x'] } : row)),
    });

    expect(lines.slice(0, 2)).toStrictEqual(['›[1] ✔ Knip  0 issues (1.2s)', '    no output']);
    expect(renderFrame(finished)).not.toContain('    no output');
    expect(withTail.slice(0, 3)).toStrictEqual([
      '›[1] ✔ Knip  0 issues (1.2s)',
      '    x',
      ' [2] · Prettier',
    ]);
  });

  it('should say when a tool has printed nothing yet', () => {
    const running = reduceAccordion(fresh(), { type: 'start', tool: 'knip' });
    const lines = renderFrame({ ...running, expanded: ['knip', 'prettier'] });

    expect(lines.slice(0, 4)).toStrictEqual([
      '›[1] ⠋ Knip  running…',
      '    no output yet',
      ' [2] · Prettier',
      '    no output yet',
    ]);
  });

  it('should show the key help', () => {
    const lines = renderFrame(fresh()).filter((line) => line !== '');

    expect(lines.at(-1)).toBe(
      '↑↓ select · enter/space/1-9 toggle · a expand failed · ctrl+c abort'
    );
  });

  it('should cut a long progress instead of wrapping it', () => {
    const state = [
      { type: 'start', tool: 'knip' },
      { type: 'progress', tool: 'knip', detail: `Processing: ${'a/'.repeat(80)}b.ts` },
    ].reduce(
      (acc, action) => reduceAccordion(acc, action as Parameters<typeof reduceAccordion>[1]),
      fresh()
    );
    const lines = renderFrame(state);

    expect(lines[1]).toBe(' [2] · Prettier');
    expect(lines[0]).toMatch(/^›\[1\] ⠋ Knip {2}running… Processing: a\/a\/.*…$/);
    expect(lines[0]?.length).toBe(100);
  });

  it('should keep a crash reason to its first line', () => {
    const state = reduceAccordion(fresh(), {
      type: 'finish',
      tool: 'prettier',
      outcome: outcome('crashed', { reason: 'TypeError: YAML Error:\nCannot read properties' }),
    });
    const lines = renderFrame(state);

    expect(lines[1]).toBe(' [2] 💥 Prettier  crashed: TypeError: YAML Error:');
    expect(lines[2]).toBe(' [3] · Jscpd');
  });

  it('should cut a long tail line instead of wrapping it', () => {
    const state = {
      ...fresh(),
      expanded: ['knip' as const],
      rows: fresh().rows.map((row) =>
        row.tool === 'knip' ? { ...row, tail: ['z'.repeat(250)] } : row
      ),
    };
    const lines = renderFrame(state);

    expect(lines[1]).toBe(`    ${'z'.repeat(95)}…`);
    expect(lines[2]).toBe(' [2] · Prettier');
  });

  it('should fall back to the status word when a finished row has no metric', () => {
    const state = reduceAccordion(fresh(), {
      type: 'finish',
      tool: 'knip',
      outcome: outcome('done'),
    });

    expect(renderFrame(state)[0]).toBe('›[1] ✔ Knip  done (1.2s)');
  });

  it('should mark the focused row and leave the first row unmarked', () => {
    const lines = renderFrame({ ...fresh(), focus: 2 });

    expect(lines.slice(0, 3)).toStrictEqual([' [1] · Knip', ' [2] · Prettier', '›[3] · Jscpd']);
  });

  it('should render a skipped row with its reason', () => {
    const state = reduceAccordion(fresh(), {
      type: 'finish',
      tool: 'stylelint',
      outcome: outcome('skipped', { reason: 'not configured' }),
    });

    expect(renderFrame(state)[4]).toBe(' [5] ⊘ Stylelint  skipped: not configured');
  });

  it('should hide the tail of a row that is not expanded', () => {
    const state = {
      ...fresh(),
      rows: fresh().rows.map((row) => (row.tool === 'eslint' ? { ...row, tail: ['x', 'y'] } : row)),
    };

    expect(renderFrame(state).slice(0, 11)).toStrictEqual(renderFrame(fresh()).slice(0, 11));
  });
});
