// Stands in for src/tool-worker.ts: speaks the worker protocol without loading a config or a tool.
import { parentPort } from 'node:worker_threads';

const blockedJobs = [];

parentPort.on('message', (message) => {
  if (message.type === 'release') {
    blockedJobs.shift()?.();

    return;
  }

  const { jobId, tool, ignoreLock } = message;
  const finish = () =>
    parentPort.postMessage({
      type: 'result',
      jobId,
      outcome: { status: 'done', durationMs: 1, metric: tool, suggestedSkills: [] },
    });

  parentPort.postMessage({
    type: 'output',
    jobId,
    stream: 'stdout',
    chunk: `${tool} ignoreLock=${ignoreLock}`,
  });
  parentPort.postMessage({
    type: 'output',
    jobId,
    stream: 'stderr',
    chunk: `FORCE_COLOR=${process.env.FORCE_COLOR}`,
  });

  if (tool === 'stylelint') {
    parentPort.postMessage({ type: 'progress', jobId, detail: 'a.css' });
  }

  if (tool === 'knip') {
    process.exit(3);
  }

  if (tool === 'eslint') {
    blockedJobs.push(finish);

    return;
  }

  finish();
});

parentPort.postMessage({ type: 'ready' });
