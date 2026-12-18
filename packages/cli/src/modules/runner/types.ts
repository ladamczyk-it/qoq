import type { TSkillCommand } from '../../helpers/skillHint.ts';
import type { TPeriodicToolName } from '../../helpers/types.ts';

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

export type TToolStatus = 'done' | 'findings' | 'crashed' | 'skipped';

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
