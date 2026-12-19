import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';

import { EExitCode } from '@ladamczyk/qoq-utils';

import { resolveCliPackagePath } from '../../helpers/paths.ts';

import { TOOL_NAMES } from './toolRegistry.ts';

import type { TToolName, TToolStatus } from './types.ts';

export interface ILastRunLogEntry {
  tool: TToolName;
  displayName: string;
  status: TToolStatus;
  durationMs: number;
  metric?: string;
  reason?: string;
  hasLog: boolean;
}

export interface ILastRunMetadata {
  timestamp: string;
  exitCode: EExitCode;
  wallDurationMs: number;
  sumToolDurationMs: number;
  tools: ILastRunLogEntry[];
}

export interface ILogStore {
  record(tool: TToolName, chunk: string): void;
  hasLog(tool: TToolName): boolean;
  write(metadata: ILastRunMetadata): void;
}

const getLogsDir = (): string => resolveCliPackagePath('/bin/logs');

export const createLogStore = (dir = getLogsDir()): ILogStore => {
  const chunksByTool = new Map<TToolName, string[]>();

  return {
    record: (tool: TToolName, chunk: string): void => {
      const chunks = chunksByTool.get(tool);

      if (chunks) {
        chunks.push(chunk);
      } else {
        chunksByTool.set(tool, [chunk]);
      }
    },
    hasLog: (tool: TToolName): boolean => chunksByTool.has(tool),
    write: (metadata: ILastRunMetadata): void => {
      mkdirSync(dir, { recursive: true });
      // Only the names qoq writes: the directory can be the user's own bin/logs when the CLI runs through npx.
      for (const tool of TOOL_NAMES) {
        rmSync(join(dir, `${tool}.log`), { force: true });
      }
      for (const [tool, chunks] of chunksByTool) {
        writeFileSync(join(dir, `${tool}.log`), chunks.join(''));
      }
      writeFileSync(join(dir, 'last-run.json'), JSON.stringify(metadata));
    },
  };
};

export const readLastRun = (dir = getLogsDir()): ILastRunMetadata | null => {
  try {
    return JSON.parse(readFileSync(join(dir, 'last-run.json'), 'utf8')) as ILastRunMetadata;
  } catch {
    return null;
  }
};

export const readToolLog = (tool: string, dir = getLogsDir()): string | null => {
  // Checked before any path is built: a name like `../last-run` never reaches the disk.
  if (!TOOL_NAMES.includes(tool as TToolName)) {
    return null;
  }
  const path = join(dir, `${tool}.log`);

  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};
