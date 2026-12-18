import { TOOL_NAMES } from './toolRegistry.ts';

import type { IExecutorOptions } from '../types.ts';
import type { IToolOutcome, TToolName } from './types.ts';

export interface IToolNode {
  tool: TToolName;
  dependsOn: TToolName[];
}

const CHECK_DEPENDENCIES: Partial<Record<TToolName, TToolName[]>> = {
  prettier: ['knip'],
  eslint: ['prettier'],
  stylelint: ['prettier'],
  jscpd: ['eslint', 'stylelint'],
};

// Under --fix these tools rewrite files the formatters and linters also write
const FIX_DEPENDENCIES: Partial<Record<TToolName, TToolName[]>> = {
  skillslint: ['prettier'],
  'justify-disable': ['eslint', 'stylelint'],
  'check-engine': ['prettier'],
  'check-target': ['prettier'],
};

export const buildToolDag = ({ fix }: Pick<IExecutorOptions, 'fix'>): IToolNode[] => {
  const dependencies = fix ? { ...CHECK_DEPENDENCIES, ...FIX_DEPENDENCIES } : CHECK_DEPENDENCIES;
  return TOOL_NAMES.map((tool) => ({ tool, dependsOn: dependencies[tool] ?? [] }));
};

export type TToolRunner = (
  request: { tool: TToolName; options: IExecutorOptions; files?: string[]; ignoreLock: boolean },
  callbacks: {
    onOutput: (stream: 'stdout' | 'stderr', chunk: string) => void;
    onProgress: (detail: string) => void;
  }
) => Promise<IToolOutcome>;

// Anything can be thrown: undefined, a circular object, a value whose toString throws
const describe = (error: unknown): string => {
  try {
    return error instanceof Error ? error.message : String(error);
  } catch {
    return 'unknown error';
  }
};

export const runDag = ({
  nodes,
  preSkipped,
  poolSize,
  runner,
  request,
  events,
}: {
  nodes: IToolNode[];
  preSkipped: Partial<Record<TToolName, string>>;
  poolSize: number;
  runner: TToolRunner;
  request: { options: IExecutorOptions; files?: string[]; namedTools?: string[] };
  events: {
    onStart: (tool: TToolName) => void;
    onOutput: (tool: TToolName, stream: 'stdout' | 'stderr', chunk: string) => void;
    onProgress: (tool: TToolName, detail: string) => void;
    onFinish: (tool: TToolName, outcome: IToolOutcome) => void;
  };
}): Promise<Partial<Record<TToolName, IToolOutcome>>> =>
  new Promise((resolve) => {
    const results: Partial<Record<TToolName, IToolOutcome>> = {};
    // Tracked by name rather than by the skip reason, which a tool may also return on its own
    const blocked = new Set<TToolName>();
    const pending = [...nodes];
    const inGraph = new Set(nodes.map(({ tool }) => tool));
    let running = 0;

    const settle = (tool: TToolName, outcome: IToolOutcome) => {
      results[tool] = outcome;
      if (outcome.status === 'crashed') {
        blocked.add(tool);
      }
      events.onFinish(tool, outcome);
    };

    const skipWithoutRunning = (node: IToolNode): boolean => {
      const preSkipReason = preSkipped[node.tool];
      const upstreamCrashed = node.dependsOn.some((dependency) => blocked.has(dependency));
      if (preSkipReason === undefined && !upstreamCrashed) {
        return false;
      }
      settle(node.tool, {
        status: 'skipped',
        reason: preSkipReason ?? 'upstream crashed',
        durationMs: 0,
        suggestedSkills: [],
      });
      if (preSkipReason === undefined) {
        blocked.add(node.tool);
      }
      return true;
    };

    const start = (node: IToolNode) => {
      running += 1;
      events.onStart(node.tool);
      const startedAt = Date.now();
      // The async wrapper turns a synchronous throw into a rejection
      const call = async () =>
        runner(
          {
            tool: node.tool,
            options: request.options,
            ...(request.files && { files: request.files }),
            ignoreLock: !!request.namedTools?.includes(node.tool),
          },
          {
            onOutput: (stream, chunk) => events.onOutput(node.tool, stream, chunk),
            onProgress: (detail) => events.onProgress(node.tool, detail),
          }
        );
      void call()
        .catch((error: unknown): IToolOutcome => ({
          status: 'crashed',
          reason: describe(error),
          durationMs: Date.now() - startedAt,
          suggestedSkills: [],
        }))
        .then((outcome) => {
          running -= 1;
          settle(node.tool, outcome);
          schedule();
        });
    };

    function schedule() {
      let progressed = true;
      while (progressed) {
        progressed = false;
        for (const node of [...pending]) {
          const isReady = node.dependsOn.every(
            (dependency) => !inGraph.has(dependency) || results[dependency]
          );
          if (!isReady) {
            continue;
          }
          if (skipWithoutRunning(node)) {
            pending.splice(pending.indexOf(node), 1);
            progressed = true;
          } else if (running < poolSize) {
            pending.splice(pending.indexOf(node), 1);
            start(node);
          }
        }
      }
      if (pending.length === 0 && running === 0) {
        resolve(results);
      }
    }

    schedule();
  });
