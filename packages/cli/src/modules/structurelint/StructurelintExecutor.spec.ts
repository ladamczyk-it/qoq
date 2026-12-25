import { writeFileSync } from 'fs';

import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { IExecutorOptions } from '../types.ts';

import { StructurelintExecutor } from './StructurelintExecutor.ts';

const { lint, format } = vi.hoisted(() => ({
  lint: vi.fn(),
  format: vi.fn(() => ''),
}));

vi.mock('@ladamczyk/structurelint', () => ({ lint, format }));

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  writeFileSync: vi.fn(),
}));

const passingResult = { root: 'src', passed: true, violations: [] };

const baseOptions: IExecutorOptions = {
  output: 'report-out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const structure = [{ name: 'src', children: [] }];

const configWithStructurelint = {
  ...dummyModulesConfig,
  modules: { structurelint: { structureRoot: 'src', structure } },
};

describe('StructurelintExecutor', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    lint.mockResolvedValue(passingResult);
    format.mockReturnValue('');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    lint.mockReset();
    format.mockReset();
    vi.mocked(writeFileSync).mockReset();
  });

  describe('getName', () => {
    it('should return the capitalized command name', () => {
      expect(new StructurelintExecutor(dummyModulesConfig, true, true).getName()).toBe(
        'Structurelint'
      );
    });
  });

  describe('run', () => {
    it('should terminate gracefully (return OK) when there is no structurelint config', async () => {
      const executor = new StructurelintExecutor(dummyModulesConfig, true, true);

      const result = await executor.run(baseOptions);

      expect(lint).not.toHaveBeenCalled();
      expect(result).toBe(EExitCode.OK);
    });

    it('should lint the inline structure without consenting to stats on its own', async () => {
      const executor = new StructurelintExecutor(configWithStructurelint, true, true);

      const result = await executor.run(baseOptions);

      expect(lint).toHaveBeenCalledWith({
        config: { structureRoot: 'src', structure, ignorePatterns: ['.qoq'] },
        stats: false,
      });
      expect(result).toBe(EExitCode.OK);
    });

    it("should pass the user's stats consent through to structurelint", async () => {
      const executor = new StructurelintExecutor(
        { ...configWithStructurelint, stats: true },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(lint).toHaveBeenCalledWith(expect.objectContaining({ stats: true }));
    });

    it('should return ERROR when validation finds violations', async () => {
      lint.mockResolvedValue({
        root: 'src',
        passed: false,
        violations: [{ path: 'src/Foo.ts', type: 'unexpected', message: 'nope' }],
      });
      const executor = new StructurelintExecutor(configWithStructurelint, true, true);

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.ERROR);
    });

    it('should print the formatted result beside the JSON report', async () => {
      format.mockReturnValue('src/Foo.ts: nope\n');
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      const executor = new StructurelintExecutor(configWithStructurelint, true, true);

      await executor.run({ ...baseOptions, json: 'true' });

      expect(writeFileSync).toHaveBeenCalledWith(
        'report-out/structurelint-report.json',
        expect.stringContaining('')
      );
      expect(format).toHaveBeenCalledWith(passingResult);
      expect(stdoutWrite).toHaveBeenCalledWith('src/Foo.ts: nope\n');
    });

    it('should default the root to "." when no structureRoot is set', async () => {
      const executor = new StructurelintExecutor(
        { ...dummyModulesConfig, modules: { structurelint: { structure } } },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(lint).toHaveBeenCalledWith({
        config: { structure, ignorePatterns: ['.qoq'] },
        stats: false,
      });
    });

    it('skips with a reason when not configured', async () => {
      const outcome = await new StructurelintExecutor(dummyModulesConfig, true, true).runTool(
        baseOptions
      );

      expect(outcome).toMatchObject({ status: 'skipped', reason: 'not configured' });
    });

    it('crashes without a structure', async () => {
      const exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      const stderrMock = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      const executor = new StructurelintExecutor(
        { ...dummyModulesConfig, modules: { structurelint: { structureRoot: 'src' } } },
        true,
        true
      );

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
      expect(outcome.reason).toContain('no `structure` was provided');
      expect(stderrMock).toHaveBeenCalledWith(
        expect.stringContaining('no `structure` was provided')
      );
      expect(exitMock).not.toHaveBeenCalled();
      expect(lint).not.toHaveBeenCalled();
    });

    it('crashes when lint throws', async () => {
      lint.mockRejectedValue(new Error('root missing'));
      const exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      const executor = new StructurelintExecutor(configWithStructurelint, true, true);

      const outcome = await executor.runTool(baseOptions);

      expect(outcome).toMatchObject({ status: 'crashed', reason: 'root missing' });
      expect(exitMock).not.toHaveBeenCalled();
    });

    it('reports the violation count', async () => {
      const executor = new StructurelintExecutor(configWithStructurelint, true, true);
      lint.mockResolvedValueOnce({
        root: 'src',
        passed: false,
        violations: [
          { path: 'src/A.ts', type: 'unexpected', message: 'nope' },
          { path: 'src/B.ts', type: 'unexpected', message: 'nope' },
        ],
      });

      const failing = await executor.runTool(baseOptions);
      const passing = await executor.runTool(baseOptions);

      expect(failing).toMatchObject({ status: 'findings', metric: '2 violations' });
      expect(passing).toMatchObject({ status: 'done', metric: '0 violations' });
    });
  });
});
