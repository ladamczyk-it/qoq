import { afterEach, describe, expect, it, vi } from 'vitest';

import { dummyModulesConfig } from '../../__tests__/common.ts';

import { createExecutor } from './toolRegistry.ts';
import { runJob } from './workerJob.ts';

import type { IExecutorOptions } from '../types.ts';
import type {
  IExecutorReporter,
  IToolOutcome,
  TMainToWorkerMessage,
  TWorkerToMainMessage,
} from './types.ts';

vi.mock('./toolRegistry.ts', () => ({ createExecutor: vi.fn() }));

const outcome: IToolOutcome = { status: 'done', durationMs: 1, suggestedSkills: [] };

const opts = (extra: Partial<IExecutorOptions> = {}): IExecutorOptions => ({
  output: '',
  fix: false,
  disableCache: false,
  concurrency: 'off',
  ...extra,
});

const message = (options: IExecutorOptions = opts(), ignoreLock = false): TMainToWorkerMessage => ({
  type: 'run',
  jobId: 7,
  tool: 'knip',
  options,
  ignoreLock,
});

const stubRunTool = (runTool: (reporter: IExecutorReporter) => Promise<IToolOutcome>) =>
  vi.mocked(createExecutor).mockReturnValue({
    runTool: (_o: unknown, _f: unknown, reporter: IExecutorReporter) => runTool(reporter),
  } as unknown as ReturnType<typeof createExecutor>);

const nextTimeFrom = (times: number[]) => (): number => times.shift() ?? 0;

describe('runJob', () => {
  const originalOut: unknown = Reflect.get(process.stdout, 'write');
  const originalErr: unknown = Reflect.get(process.stderr, 'write');

  afterEach(() => {
    Reflect.set(process.stdout, 'write', originalOut);
    Reflect.set(process.stderr, 'write', originalErr);
    vi.mocked(createExecutor).mockReset();
  });

  it("posts a job's output before its result", async () => {
    stubRunTool(() => {
      process.stdout.write('a');
      process.stderr.write('b');

      return Promise.resolve(outcome);
    });
    const posted: TWorkerToMainMessage[] = [];

    await runJob(message(), dummyModulesConfig, (m) => posted.push(m));

    expect(posted).toStrictEqual([
      { type: 'output', jobId: 7, stream: 'stdout', chunk: 'a' },
      { type: 'output', jobId: 7, stream: 'stderr', chunk: 'b' },
      { type: 'result', jobId: 7, outcome },
    ]);
  });

  it('restores the write functions', async () => {
    stubRunTool(() => Promise.resolve(outcome));
    await runJob(message(), dummyModulesConfig, vi.fn());

    expect(Reflect.get(process.stdout, 'write')).toBe(originalOut);
    expect(Reflect.get(process.stderr, 'write')).toBe(originalErr);

    stubRunTool(() => Promise.reject(new Error('boom')));
    await expect(runJob(message(), dummyModulesConfig, vi.fn())).rejects.toThrow('boom');

    expect(Reflect.get(process.stdout, 'write')).toBe(originalOut);
    expect(Reflect.get(process.stderr, 'write')).toBe(originalErr);
  });

  it('throttles progress to one per 50ms', async () => {
    stubRunTool((reporter) => {
      reporter.onProgress?.('first');
      reporter.onProgress?.('second');
      reporter.onProgress?.('third');

      return Promise.resolve(outcome);
    });
    const times = [0, 20, 60];
    const posted: TWorkerToMainMessage[] = [];

    await runJob(message(), dummyModulesConfig, (m) => posted.push(m), nextTimeFrom(times));

    expect(posted.filter((m) => m.type === 'progress')).toStrictEqual([
      { type: 'progress', jobId: 7, detail: 'first' },
      { type: 'progress', jobId: 7, detail: 'third' },
    ]);
  });

  it('builds the executor from the message', async () => {
    stubRunTool(() => Promise.resolve(outcome));

    await runJob(message(opts({ warmup: true }), true), dummyModulesConfig, vi.fn());

    expect(createExecutor).toHaveBeenCalledWith('knip', dummyModulesConfig, {
      silent: true,
      ignoreLock: true,
    });
  });
});
