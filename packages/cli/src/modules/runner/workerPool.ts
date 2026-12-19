import { Worker } from 'node:worker_threads';

import c from 'picocolors';

import type { TToolRunner } from './dagScheduler.ts';
import type {
  IToolOutcome,
  IWorkerInitData,
  TMainToWorkerMessage,
  TWorkerToMainMessage,
} from './types.ts';

interface IJob {
  id: number;
  request: Parameters<TToolRunner>[0];
  callbacks: Parameters<TToolRunner>[1];
  startedAt: number;
  resolve: (outcome: IToolOutcome) => void;
}

interface IPoolWorker {
  worker: Worker;
  isReady: boolean;
  job: IJob | undefined;
  failure?: string;
}

// A worker's stdout is never a TTY, so without this ESLint, Prettier and picocolors drop colour there
const getDefaultEnv = (): NodeJS.ProcessEnv => ({
  ...process.env,
  ...(c.isColorSupported && !process.env.NO_COLOR ? { FORCE_COLOR: '1' } : {}),
});

const createCrash = (reason: string, durationMs: number): IToolOutcome => ({
  status: 'crashed',
  reason,
  durationMs,
  suggestedSkills: [],
});

export class WorkerPool {
  private readonly members = new Set<IPoolWorker>();
  private readonly queue: IJob[] = [];
  private lastJobId = 0;
  private isClosed = false;

  constructor(
    private readonly options: {
      size: number;
      workspaces?: string[];
      workerUrl?: URL;
      env?: NodeJS.ProcessEnv;
    }
  ) {}

  run: TToolRunner = (request, callbacks) =>
    new Promise((resolve) => {
      if (this.isClosed) {
        resolve(createCrash('worker pool closed', 0));

        return;
      }
      this.lastJobId += 1;
      this.queue.push({ id: this.lastJobId, request, callbacks, startedAt: 0, resolve });
      this.dispatch();
    });

  async close(): Promise<void> {
    this.isClosed = true;
    // Emptied before terminating: a worker's exit hands the next waiting job to a fresh worker
    for (const job of this.queue.splice(0)) {
      job.resolve(createCrash('worker pool closed', 0));
    }
    await Promise.all([...this.members].map(({ worker }) => worker.terminate()));
  }

  private dispatch(): void {
    while (this.queue.length) {
      const member = this.findIdleWorker() ?? this.spawn();

      if (!member) {
        return;
      }
      const job = this.queue.shift();

      if (job) {
        job.startedAt = Date.now();
        member.job = job;
        this.postJob(member);
      }
    }
  }

  private findIdleWorker(): IPoolWorker | undefined {
    return [...this.members].find(({ job, failure }) => !job && failure === undefined);
  }

  private spawn(): IPoolWorker | undefined {
    const { size, workspaces, workerUrl, env = getDefaultEnv() } = this.options;

    if (this.members.size >= size) {
      return undefined;
    }
    const worker = new Worker(workerUrl ?? new URL('./tool-worker.js', import.meta.url), {
      workerData: (workspaces ? { workspaces } : {}) satisfies IWorkerInitData,
      env,
      stdout: true,
      stderr: true,
    });
    const member: IPoolWorker = { worker, isReady: false, job: undefined };

    // Tool output arrives as messages; whatever else reaches the streams is drained and dropped
    worker.stdout.resume();
    worker.stderr.resume();
    worker.on('message', (message: TWorkerToMainMessage) => this.receive(member, message));
    // Node always emits 'exit' after 'error', so the job settles once, there
    worker.on('error', (error: unknown) => {
      member.failure = error instanceof Error ? error.message : String(error);
    });
    worker.on('exit', (exitCode) => this.dropWorker(member, exitCode));
    this.members.add(member);

    return member;
  }

  private postJob({ worker, isReady, job }: IPoolWorker): void {
    if (isReady && job) {
      worker.postMessage({
        type: 'run',
        jobId: job.id,
        ...job.request,
      } satisfies TMainToWorkerMessage);
    }
  }

  private receive(member: IPoolWorker, message: TWorkerToMainMessage): void {
    if (message.type === 'ready') {
      member.isReady = true;
      this.postJob(member);

      return;
    }
    const { job } = member;

    if (job?.id !== message.jobId) {
      return;
    }

    if (message.type === 'output') {
      job.callbacks.onOutput(message.stream, message.chunk);
    } else if (message.type === 'progress') {
      job.callbacks.onProgress(message.detail);
    } else {
      member.job = undefined;
      job.resolve(message.outcome);
      this.dispatch();
    }
  }

  private dropWorker(member: IPoolWorker, exitCode: number): void {
    const { job, failure = `worker exited with code ${exitCode}` } = member;

    this.members.delete(member);
    job?.resolve(createCrash(failure, Date.now() - job.startedAt));
    this.dispatch();
  }
}
