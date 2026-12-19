import { parentPort, workerData } from 'node:worker_threads';

import { loadModulesConfig } from './modules/index.ts';
import { runJob } from './modules/runner/workerJob.ts';

import type { IWorkerInitData, TMainToWorkerMessage } from './modules/runner/types.ts';

const port = parentPort;

if (port) {
  const modulesConfig = await loadModulesConfig((workerData as IWorkerInitData).workspaces);

  port.postMessage({ type: 'ready' });
  port.on('message', (message: TMainToWorkerMessage) => {
    void runJob(message, modulesConfig, (outgoing) => port.postMessage(outgoing));
  });
}
