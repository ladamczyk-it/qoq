import { createExecutor } from './toolRegistry.ts';

import type { IModulesConfig } from '../types.ts';
import type { TMainToWorkerMessage, TWorkerToMainMessage } from './types.ts';

const PROGRESS_INTERVAL_MS = 50;

// Output is captured by swapping the write functions, not with `new Worker({ stdout: true })`:
// stream events aren't ordered with postMessage, so a job's last bytes could land in the next job.
export const runJob = async (
  message: TMainToWorkerMessage,
  modulesConfig: IModulesConfig,
  post: (outgoing: TWorkerToMainMessage) => void,
  now = () => Date.now()
): Promise<void> => {
  const { jobId } = message;
  const originalStdout: unknown = Reflect.get(process.stdout, 'write');
  const originalStderr: unknown = Reflect.get(process.stderr, 'write');
  const capture =
    (stream: 'stdout' | 'stderr') =>
    (chunk: unknown): boolean => {
      post({ type: 'output', jobId, stream, chunk: String(chunk) });

      return true;
    };
  let lastProgressAt: number | undefined;

  Reflect.set(process.stdout, 'write', capture('stdout'));
  Reflect.set(process.stderr, 'write', capture('stderr'));

  try {
    const executor = createExecutor(message.tool, modulesConfig, {
      silent: !!message.options.silent || !!message.options.warmup,
      ignoreLock: message.ignoreLock,
    });
    const outcome = await executor.runTool(message.options, message.files, {
      onProgress: (detail) => {
        const at = now();

        if (lastProgressAt !== undefined && at - lastProgressAt < PROGRESS_INTERVAL_MS) {
          return;
        }
        lastProgressAt = at;
        post({ type: 'progress', jobId, detail });
      },
    });

    post({ type: 'result', jobId, outcome });
  } finally {
    Reflect.set(process.stdout, 'write', originalStdout);
    Reflect.set(process.stderr, 'write', originalStderr);
  }
};
