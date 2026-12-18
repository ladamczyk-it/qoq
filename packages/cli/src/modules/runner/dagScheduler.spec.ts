import { setImmediate as flushMicrotasks } from 'timers/promises';

import { describe, expect, it } from 'vitest';

import { buildToolDag, runDag } from './dagScheduler.ts';

import type { IExecutorOptions } from '../types.ts';
import type { TToolRunner } from './dagScheduler.ts';
import type { IToolOutcome, TToolName } from './types.ts';

const options = { fix: false } as IExecutorOptions;

interface IDeferred {
  promise: Promise<IToolOutcome>;
  resolve: (value: IToolOutcome) => void;
  reject: (reason: unknown) => void;
}

// Promise.withResolvers is missing from the project's TypeScript lib
const createDeferred = (): IDeferred => {
  const deferred = {} as IDeferred;
  deferred.promise = new Promise<IToolOutcome>((resolve, reject) => {
    deferred.resolve = resolve;
    deferred.reject = reject;
  });
  return deferred;
};

const outcome = (status: IToolOutcome['status']): IToolOutcome => ({
  status,
  durationMs: 5,
  suggestedSkills: [],
});

// Every runner call stays pending until the spec settles it, so the spec owns the settle order
const createHarness = () => {
  const deferreds = new Map<TToolName, IDeferred>();
  const calls: TToolName[] = [];
  const requests: Parameters<TToolRunner>[0][] = [];
  const started: TToolName[] = [];
  const finished: [TToolName, IToolOutcome][] = [];
  let unresolved = 0;
  let peakUnresolved = 0;

  const runner: TToolRunner = (request) => {
    const deferred = createDeferred();
    deferreds.set(request.tool, deferred);
    calls.push(request.tool);
    requests.push(request);
    unresolved += 1;
    peakUnresolved = Math.max(peakUnresolved, unresolved);
    return deferred.promise;
  };

  const settle = (tool: TToolName, status: IToolOutcome['status'] = 'done') => {
    unresolved -= 1;
    deferreds.get(tool)?.resolve(outcome(status));
  };

  const reject = (tool: TToolName, error: unknown) => {
    unresolved -= 1;
    deferreds.get(tool)?.reject(error);
  };

  const events = {
    onStart: (tool: TToolName) => started.push(tool),
    onOutput: () => undefined,
    onProgress: () => undefined,
    onFinish: (tool: TToolName, result: IToolOutcome) => finished.push([tool, result]),
  };

  // Settles calls in the order they were made until `count` tools have been called
  const settleAll = async (count: number) => {
    for (let index = 0; index < count; index += 1) {
      await flushMicrotasks();
      settle(calls[index] as TToolName);
    }
  };

  return {
    calls,
    requests,
    started,
    finished,
    runner,
    events,
    settle,
    reject,
    settleAll,
    peak: () => peakUnresolved,
  };
};

describe('buildToolDag', () => {
  it('builds the check DAG', () => {
    expect(buildToolDag({ fix: false })).toStrictEqual([
      { tool: 'knip', dependsOn: [] },
      { tool: 'prettier', dependsOn: ['knip'] },
      { tool: 'jscpd', dependsOn: ['eslint', 'stylelint'] },
      { tool: 'eslint', dependsOn: ['prettier'] },
      { tool: 'stylelint', dependsOn: ['prettier'] },
      { tool: 'structurelint', dependsOn: [] },
      { tool: 'skillslint', dependsOn: [] },
      { tool: 'justify-disable', dependsOn: [] },
      { tool: 'outdated', dependsOn: [] },
      { tool: 'check-engine', dependsOn: [] },
      { tool: 'check-target', dependsOn: [] },
    ]);
  });

  it('orders file writers under fix', () => {
    expect(buildToolDag({ fix: true })).toStrictEqual([
      { tool: 'knip', dependsOn: [] },
      { tool: 'prettier', dependsOn: ['knip'] },
      { tool: 'jscpd', dependsOn: ['eslint', 'stylelint'] },
      { tool: 'eslint', dependsOn: ['prettier'] },
      { tool: 'stylelint', dependsOn: ['prettier'] },
      { tool: 'structurelint', dependsOn: [] },
      { tool: 'skillslint', dependsOn: ['prettier'] },
      { tool: 'justify-disable', dependsOn: ['eslint', 'stylelint'] },
      { tool: 'outdated', dependsOn: [] },
      { tool: 'check-engine', dependsOn: ['prettier'] },
      { tool: 'check-target', dependsOn: ['prettier'] },
    ]);
  });
});

describe('runDag pool', () => {
  it('never exceeds the pool size', async () => {
    const harness = createHarness();
    const wave1 = ['knip', 'structurelint', 'skillslint', 'justify-disable', 'outdated'];
    const nodes = buildToolDag({ fix: false }).filter(({ tool }) => wave1.includes(tool));

    const done = runDag({
      nodes,
      preSkipped: {},
      poolSize: 2,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();

    expect(harness.calls).toStrictEqual(['knip', 'structurelint']);

    await harness.settleAll(5);
    await done;

    expect(harness.calls).toStrictEqual(wave1);
    expect(harness.peak()).toBe(2);
  });
});

describe('runDag dependencies', () => {
  it('starts a node only after its dependencies settle', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();

    expect(harness.calls).toStrictEqual([
      'knip',
      'structurelint',
      'skillslint',
      'justify-disable',
      'outdated',
      'check-engine',
      'check-target',
    ]);

    harness.settle('knip');
    await flushMicrotasks();

    expect(harness.calls.slice(7)).toStrictEqual(['prettier']);

    harness.settle('prettier');
    await flushMicrotasks();

    expect(harness.calls.slice(8)).toStrictEqual(['eslint', 'stylelint']);

    harness.settle('eslint');
    await flushMicrotasks();

    expect(harness.calls).not.toContain('jscpd');

    harness.settle('stylelint');
    await flushMicrotasks();

    expect(harness.calls.slice(10)).toStrictEqual(['jscpd']);

    await harness.settleAll(11);
    await done;
  });

  it('treats a dependency outside the graph as satisfied', async () => {
    const harness = createHarness();
    const nodes = buildToolDag({ fix: false }).filter(({ tool }) =>
      ['eslint', 'jscpd'].includes(tool)
    );

    const done = runDag({
      nodes,
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();

    expect(harness.calls).toStrictEqual(['eslint']);

    harness.settle('eslint');
    await flushMicrotasks();

    expect(harness.calls).toStrictEqual(['eslint', 'jscpd']);

    harness.settle('jscpd');
    await done;
  });
});

describe('runDag outcomes', () => {
  it('skips crash dependents transitively', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();
    harness.settle('knip', 'crashed');
    await flushMicrotasks();

    expect(harness.calls).toStrictEqual([
      'knip',
      'structurelint',
      'skillslint',
      'justify-disable',
      'outdated',
      'check-engine',
      'check-target',
    ]);

    for (const tool of harness.calls.slice(1)) {
      harness.settle(tool);
    }
    const results = await done;
    const upstreamCrashed = {
      status: 'skipped',
      reason: 'upstream crashed',
      durationMs: 0,
      suggestedSkills: [],
    };

    expect(results.prettier).toStrictEqual(upstreamCrashed);
    expect(results.eslint).toStrictEqual(upstreamCrashed);
    expect(results.stylelint).toStrictEqual(upstreamCrashed);
    expect(results.jscpd).toStrictEqual(upstreamCrashed);
    expect(results.structurelint?.status).toBe('done');
    expect(results.skillslint?.status).toBe('done');
    expect(results.outdated?.status).toBe('done');
  });

  it('lets findings satisfy edges', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();
    harness.settle('knip');
    await flushMicrotasks();
    harness.settle('prettier');
    await flushMicrotasks();
    harness.settle('eslint', 'findings');
    harness.settle('stylelint');
    await flushMicrotasks();

    expect(harness.calls.slice(10)).toStrictEqual(['jscpd']);

    await harness.settleAll(11);
    await done;
  });

  it('satisfies edges through a pre-skipped node', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: { prettier: 'skipped by flag' },
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();

    expect(harness.calls).not.toContain('eslint');

    harness.settle('knip');
    await flushMicrotasks();

    expect(harness.calls.slice(7)).toStrictEqual(['eslint', 'stylelint']);
    expect(harness.calls).not.toContain('prettier');
    expect(harness.started).not.toContain('prettier');
    expect(harness.finished).toContainEqual([
      'prettier',
      { status: 'skipped', reason: 'skipped by flag', durationMs: 0, suggestedSkills: [] },
    ]);

    await harness.settleAll(10);
    const results = await done;

    expect(results.prettier).toStrictEqual({
      status: 'skipped',
      reason: 'skipped by flag',
      durationMs: 0,
      suggestedSkills: [],
    });
  });

  it('turns a rejected runner into a crash', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();
    harness.settle('knip');
    await flushMicrotasks();
    harness.settle('prettier');
    await flushMicrotasks();
    harness.reject('stylelint', new Error('worker died'));
    await flushMicrotasks();

    expect(harness.finished.map(([tool]) => tool)).toContain('stylelint');

    await harness.settleAll(9);
    const results = await done;

    expect(results.stylelint?.status).toBe('crashed');
    expect(results.stylelint?.reason).toContain('worker died');
    expect(results.stylelint?.suggestedSkills).toStrictEqual([]);
    expect(results.jscpd).toStrictEqual({
      status: 'skipped',
      reason: 'upstream crashed',
      durationMs: 0,
      suggestedSkills: [],
    });
  });
});

describe('runDag reporting and requests', () => {
  it('reports every tool once', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: { outdated: 'not selected' },
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await harness.settleAll(10);
    await done;

    expect(harness.finished.map(([tool]) => tool).sort()).toStrictEqual([
      'check-engine',
      'check-target',
      'eslint',
      'jscpd',
      'justify-disable',
      'knip',
      'outdated',
      'prettier',
      'skillslint',
      'structurelint',
      'stylelint',
    ]);
    expect(harness.started).toHaveLength(10);
    expect(harness.started).not.toContain('outdated');
  });

  it('omits a tool that is not in nodes', async () => {
    const harness = createHarness();
    const nodes = buildToolDag({ fix: false }).filter(({ tool }) => tool !== 'check-target');

    const done = runDag({
      nodes,
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await harness.settleAll(10);
    const results = await done;

    expect(harness.finished).toHaveLength(10);
    expect(harness.finished.map(([tool]) => tool)).not.toContain('check-target');
    expect(results).not.toHaveProperty('check-target');
  });

  it('starts ready nodes in node order', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: {},
      poolSize: 1,
      runner: harness.runner,
      request: { options },
      events: harness.events,
    });
    await flushMicrotasks();

    expect(harness.calls).toStrictEqual(['knip']);

    await harness.settleAll(11);
    await done;

    expect(harness.calls).toStrictEqual([
      'knip',
      'prettier',
      'eslint',
      'stylelint',
      'jscpd',
      'structurelint',
      'skillslint',
      'justify-disable',
      'outdated',
      'check-engine',
      'check-target',
    ]);
  });

  it('sets ignoreLock for named tools', async () => {
    const harness = createHarness();

    const done = runDag({
      nodes: buildToolDag({ fix: false }),
      preSkipped: {},
      poolSize: 11,
      runner: harness.runner,
      request: { options, namedTools: ['outdated'] },
      events: harness.events,
    });
    await harness.settleAll(11);
    await done;

    const ignoreLockOf = (tool: TToolName) =>
      harness.requests.find((request) => request.tool === tool)?.ignoreLock;

    expect(ignoreLockOf('outdated')).toBe(true);
    expect(ignoreLockOf('knip')).toBe(false);
  });

  it('passes runner output and progress through with the tool name', async () => {
    const outputs: unknown[] = [];
    const progress: unknown[] = [];
    const runner: TToolRunner = (request, callbacks) => {
      callbacks.onOutput('stderr', 'boom');
      callbacks.onProgress('3/10');
      return Promise.resolve(outcome('done'));
    };

    await runDag({
      nodes: [{ tool: 'knip', dependsOn: [] }],
      preSkipped: {},
      poolSize: 1,
      runner,
      request: { options },
      events: {
        onStart: () => undefined,
        onOutput: (...args) => outputs.push(args),
        onProgress: (...args) => progress.push(args),
        onFinish: () => undefined,
      },
    });

    expect(outputs).toStrictEqual([['knip', 'stderr', 'boom']]);
    expect(progress).toStrictEqual([['knip', '3/10']]);
  });
});

describe('runDag thrown values', () => {
  const rejectWith = (reason: unknown) => {
    const deferred = createDeferred();
    deferred.reject(reason);
    return deferred.promise;
  };

  const runKnipWith = (runner: TToolRunner) =>
    runDag({
      nodes: [{ tool: 'knip', dependsOn: [] }],
      preSkipped: {},
      poolSize: 1,
      runner,
      request: { options },
      events: {
        onStart: () => undefined,
        onOutput: () => undefined,
        onProgress: () => undefined,
        onFinish: () => undefined,
      },
    });

  it('counts a synchronous throw as a crash', async () => {
    const results = await runKnipWith(() => {
      throw new Error('sync boom');
    });

    expect(results.knip?.status).toBe('crashed');
    expect(results.knip?.reason).toBe('sync boom');
  });

  it('describes undefined and circular values', async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    const undefinedResults = await runKnipWith(() => rejectWith(undefined));
    const circularResults = await runKnipWith(() => rejectWith(circular));
    const hostileResults = await runKnipWith(() => rejectWith(Object.create(null)));

    expect(undefinedResults.knip?.reason).toBe('undefined');
    expect(circularResults.knip?.reason).toBe('[object Object]');
    expect(hostileResults.knip?.reason).toBe('unknown error');
  });
});
