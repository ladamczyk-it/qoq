import type { TSkillCommand } from '../../helpers/skillHint.ts';
import type { TPeriodicToolName } from '../../helpers/types.ts';
import type { IExecutorOptions } from '../types.ts';

export type TToolName =
  | 'knip'
  | 'prettier'
  | 'jscpd'
  | 'eslint'
  | 'stylelint'
  | 'structurelint'
  | 'skillslint'
  | 'justify-disable'
  | TPeriodicToolName;

type TToolStatus = 'done' | 'findings' | 'crashed' | 'skipped';

export interface IToolOutcome {
  status: TToolStatus;
  durationMs: number;
  metric?: string;
  reason?: string;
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
