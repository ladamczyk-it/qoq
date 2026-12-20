import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkerPool } from './workerPool.ts';

import type { IExecutorOptions } from '../types.ts';
import type { TToolName } from './types.ts';
import type { Worker } from 'node:worker_threads';

const colors = vi.hoisted(() => ({ isColorSupported: true }));

vi.mock('picocolors', () => ({ default: colors }));

const workerUrl = new URL('../../__tests__/fixtures/fake-tool-worker.mjs', import.meta.url);

const options: IExecutorOptions = {
  output: '',
  fix: false,
  disableCache: false,
  concurrency: 'off',
};

const request = (tool: TToolName, ignoreLock = false) => ({ tool, options, ignoreLock });

const ignoreCallbacks = { onOutput: () => undefined, onProgress: () => undefined };

const createSignal = () => {
  let fire: () => void = () => undefined;
  const fired = new Promise<void>((resolve) => {
    fire = resolve;
  });

  return { fire, fired };
};

const recordStdout =
  (events: string[], index: number, fire: () => void) => (stream: 'stdout' | 'stderr') => {
    if (stream === 'stdout') {
      events.push(`start ${index}`);
      fire();
    }
  };

describe('WorkerPool', () => {
  // Node announces every worker this process creates, so the pool needs no test-only accessor
  let workers: Worker[] = [];
  const trackWorker = (worker: Worker) => workers.push(worker);

  beforeEach(() => {
    workers = [];
    process.on('worker', trackWorker);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    process.off('worker', trackWorker);
    await Promise.all(workers.map((worker) => worker.terminate()));
  });

  it('runs a job and forwards its output', async () => {
    const pool = new WorkerPool({ size: 1, workerUrl, env: {} });
    const events: unknown[] = [];

    const outcome = await pool
      .run(request('format', true), {
        ...ignoreCallbacks,
        onOutput: (stream, chunk) => events.push([stream, chunk]),
      })
      .finally(() => events.push('resolved'));

    expect(outcome).toStrictEqual({
      status: 'done',
      durationMs: 1,
      metric: 'format',
      suggestedSkills: [],
    });
    expect(events).toStrictEqual([
      ['stdout', 'format ignoreLock=true'],
      ['stderr', 'FORCE_COLOR=undefined'],
      'resolved',
    ]);
  });

  it('caps workers at its size', async () => {
    const pool = new WorkerPool({ size: 2, workerUrl, env: {} });
    const events: string[] = [];
    const started = [0, 1, 2].map(() => createSignal());
    const runBlockingJob = async (index: number) => {
      await pool.run(request('lint'), {
        ...ignoreCallbacks,
        onOutput: recordStdout(events, index, () => started[index]?.fire()),
      });
      events.push(`result ${index}`);
    };
    const jobs = [0, 1, 2].map((index) => runBlockingJob(index));

    await Promise.all([started[0]?.fired, started[1]?.fired]);
    workers[0]?.postMessage({ type: 'release' });
    await jobs[0];
    await started[2]?.fired;

    expect(workers).toHaveLength(2);
    expect(events.slice(0, 2).sort()).toStrictEqual(['start 0', 'start 1']);
    expect(events.slice(2)).toStrictEqual(['result 0', 'start 2']);

    workers.forEach((worker) => worker.postMessage({ type: 'release' }));
    await Promise.all(jobs);
  });

  it('spawns workers lazily', async () => {
    const pool = new WorkerPool({ size: 7, workerUrl, env: {} });

    await pool.run(request('format'), ignoreCallbacks);

    expect(workers).toHaveLength(1);
  });

  it('turns a dead worker into a crash', async () => {
    const pool = new WorkerPool({ size: 1, workerUrl, env: {} });

    const crashed = await pool.run(request('knip'), ignoreCallbacks);
    const next = await pool.run(request('format'), ignoreCallbacks);

    expect(crashed).toStrictEqual({
      status: 'crashed',
      reason: 'worker exited with code 3',
      durationMs: expect.any(Number),
      suggestedSkills: [],
    });
    expect(next.status).toBe('done');
    expect(workers).toHaveLength(2);
  });

  it('terminates workers on close', async () => {
    const pool = new WorkerPool({ size: 1, workerUrl, env: {} });
    const started = createSignal();
    const job = pool.run(request('lint'), { ...ignoreCallbacks, onOutput: started.fire });
    const exitCodes: number[] = [];

    await started.fired;
    workers[0]?.once('exit', (code) => exitCodes.push(code));
    await pool.close();

    expect(exitCodes).toHaveLength(1);
    expect((await job).status).toBe('crashed');
  });

  it('forwards colour support to workers', async () => {
    const readForceColor = async (isColorSupported: boolean, noColor?: string) => {
      const chunks: string[] = [];

      colors.isColorSupported = isColorSupported;
      vi.stubEnv('FORCE_COLOR', undefined);
      vi.stubEnv('NO_COLOR', noColor);
      await new WorkerPool({ size: 1, workerUrl }).run(request('format'), {
        ...ignoreCallbacks,
        onOutput: (stream, chunk) => chunks.push(chunk),
      });

      return chunks[1];
    };

    expect(await readForceColor(true)).toBe('FORCE_COLOR=1');
    expect(await readForceColor(true, '1')).toBe('FORCE_COLOR=undefined');
    expect(await readForceColor(false)).toBe('FORCE_COLOR=undefined');
  });

  it('forwards progress', async () => {
    const pool = new WorkerPool({ size: 1, workerUrl, env: {} });
    const details: string[] = [];

    await pool.run(request('stylelint'), {
      ...ignoreCallbacks,
      onProgress: (detail) => details.push(detail),
    });

    expect(details).toStrictEqual(['a.css']);
  });

  it('crashes every job whose worker dies before it is ready', async () => {
    const failingWorker = `
      import { workerData } from 'node:worker_threads';
      throw new Error('cannot load ' + workerData.workspaces);
    `;
    const pool = new WorkerPool({
      size: 1,
      workspaces: ['packages/a'],
      workerUrl: new URL(`data:text/javascript,${encodeURIComponent(failingWorker)}`),
      env: {},
    });

    const outcomes = await Promise.all([
      pool.run(request('format'), ignoreCallbacks),
      pool.run(request('lint'), ignoreCallbacks),
    ]);

    expect(outcomes.map(({ status, reason }) => [status, reason])).toStrictEqual([
      ['crashed', 'cannot load packages/a'],
      ['crashed', 'cannot load packages/a'],
    ]);
    expect(workers).toHaveLength(2);
  });

  it('settles waiting jobs on close without spawning for them', async () => {
    const pool = new WorkerPool({ size: 1, workerUrl, env: {} });
    const started = createSignal();

    void pool.run(request('lint'), { ...ignoreCallbacks, onOutput: started.fire });
    const waiting = pool.run(request('format'), ignoreCallbacks);

    await started.fired;
    await pool.close();

    const late = pool.run(request('format'), ignoreCallbacks);

    expect([(await waiting).reason, (await late).reason]).toStrictEqual([
      'worker pool closed',
      'worker pool closed',
    ]);
    expect(workers).toHaveLength(1);
  });
});
