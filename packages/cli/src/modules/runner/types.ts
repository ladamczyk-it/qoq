import type { TSkillCommand } from '../../helpers/skillHint.ts';
import type { TPeriodicToolName } from '../../helpers/types.ts';
import type { IExecutorOptions } from '../types.ts';
import type { IRunSummary } from './summary.ts';

export type TToolName =
  | 'knip'
  | 'format'
  | 'jscpd'
  | 'lint'
  | 'stylelint'
  | 'structurelint'
  | 'skillslint'
  | 'justify-disable'
  | TPeriodicToolName;

export type TToolStatus = 'done' | 'findings' | 'crashed' | 'skipped';

export interface IToolOutcome {
  status: TToolStatus;
  durationMs: number;
  metric?: string;
  reason?: string;
  // The tool passed but has something to report, so its row is yellow and not green.
  isAdvisory?: boolean;
  suggestedSkills: TSkillCommand[];
}

export interface IExecutorReporter {
  onProgress?: (detail: string) => void;
}

export type TMainToWorkerMessage = {
  type: 'run';
  jobId: number;
  tool: TToolName;
  options: IExecutorOptions;
  files?: string[];
  ignoreLock: boolean;
};

export type TWorkerToMainMessage =
  | { type: 'ready' }
  | { type: 'output'; jobId: number; stream: 'stdout' | 'stderr'; chunk: string }
  | { type: 'progress'; jobId: number; detail: string }
  | { type: 'result'; jobId: number; outcome: IToolOutcome };

export interface IWorkerInitData {
  workspaces?: string[];
}

export type TRunMode = 'silent' | 'plain' | 'ink';

export interface IRunReporter {
  onToolStart(tool: TToolName): void;
  onToolProgress(tool: TToolName, detail: string): void;
  onToolOutput(tool: TToolName, stream: 'stdout' | 'stderr', chunk: string): void;
  onToolFinish(tool: TToolName, outcome: IToolOutcome): void;
  finish(summary: IRunSummary, wallMs: number): Promise<void>;
}

export const selectRunMode = (
  options: Pick<IExecutorOptions, 'json' | 'warmup' | 'silent' | 'ci'>,
  files: string[] | undefined,
  isTty: boolean
): TRunMode => {
  if (options.json || options.warmup || options.silent) {
    return 'silent';
  }
  return isTty && !options.ci && !files?.length ? 'ink' : 'plain';
};
