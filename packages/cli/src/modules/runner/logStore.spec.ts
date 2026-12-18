import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLogStore, readLastRun, readToolLog } from './logStore.ts';

import type { ILastRunMetadata } from './logStore.ts';

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();

  return {
    ...actual,
    existsSync: vi.fn(actual.existsSync),
    readFileSync: vi.fn(actual.readFileSync),
  };
});

describe('logStore', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'qoq-logs-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("should write each tool's output and the run metadata", () => {
    const metadata: ILastRunMetadata = {
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: EExitCode.OK,
      wallDurationMs: 1500,
      sumToolDurationMs: 1200,
      tools: [
        {
          tool: 'eslint',
          displayName: 'ESLint',
          status: 'done',
          durationMs: 1200,
          metric: '0 findings',
          hasLog: true,
        },
      ],
    };
    const store = createLogStore(dir);

    store.record('eslint', 'a');
    store.record('eslint', 'b');
    store.write(metadata);

    expect(readFileSync(join(dir, 'eslint.log'), 'utf8')).toBe('ab');
    expect(JSON.parse(readFileSync(join(dir, 'last-run.json'), 'utf8'))).toStrictEqual(metadata);
  });

  it('should drop logs from an older run', () => {
    const metadata: ILastRunMetadata = {
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: EExitCode.OK,
      wallDurationMs: 900,
      sumToolDurationMs: 800,
      tools: [],
    };
    const olderRun = createLogStore(dir);
    olderRun.record('knip', 'unused export');
    olderRun.write(metadata);
    expect(existsSync(join(dir, 'knip.log'))).toBe(true);

    const newerRun = createLogStore(dir);
    newerRun.write(metadata);

    expect(existsSync(join(dir, 'knip.log'))).toBe(false);
    expect(newerRun.hasLog('knip')).toBe(false);
  });

  it('should create the logs directory', () => {
    const logsDir = join(dir, 'bin', 'logs');
    const metadata: ILastRunMetadata = {
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: EExitCode.OK,
      wallDurationMs: 300,
      sumToolDurationMs: 250,
      tools: [],
    };

    createLogStore(logsDir).write(metadata);

    expect(existsSync(join(logsDir, 'last-run.json'))).toBe(true);
  });

  it('should read no run when metadata is absent or broken', () => {
    expect(readLastRun(dir)).toBeNull();

    writeFileSync(join(dir, 'last-run.json'), 'not json');

    expect(readLastRun(dir)).toBeNull();
  });

  it('should read back the last run', () => {
    const metadata: ILastRunMetadata = {
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: EExitCode.ERROR,
      wallDurationMs: 2100,
      sumToolDurationMs: 1900,
      tools: [
        {
          tool: 'knip',
          displayName: 'Knip',
          status: 'findings',
          durationMs: 1900,
          metric: '2 findings',
          hasLog: true,
        },
      ],
    };

    createLogStore(dir).write(metadata);

    expect(readLastRun(dir)).toStrictEqual(metadata);
  });

  it("should read a tool's log", () => {
    writeFileSync(join(dir, 'eslint.log'), 'lint output');

    expect(readToolLog('eslint', dir)).toBe('lint output');
    expect(readToolLog('stylelint', dir)).toBeNull();
  });

  it('should refuse names outside the tool list before touching the filesystem', () => {
    vi.clearAllMocks();

    expect(readToolLog('../last-run', dir)).toBeNull();
    expect(readToolLog('package.json', dir)).toBeNull();
    expect(readFileSync).not.toHaveBeenCalled();
    expect(existsSync).not.toHaveBeenCalled();
  });

  it('should leave files it did not write alone', () => {
    writeFileSync(join(dir, 'server.log'), 'user server output');
    const metadata: ILastRunMetadata = {
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: EExitCode.OK,
      wallDurationMs: 400,
      sumToolDurationMs: 350,
      tools: [],
    };

    createLogStore(dir).write(metadata);

    expect(readFileSync(join(dir, 'server.log'), 'utf8')).toBe('user server output');
  });
});
