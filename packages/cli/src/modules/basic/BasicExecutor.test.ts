import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { QoqConfig } from '../../helpers/types.ts';
import { IExecutorOptions } from '../types.ts';

import { BasicExecutor } from './BasicExecutor.ts';

import type { TRulesRecord } from './checks.ts';

const { configs } = vi.hoisted(() => ({
  configs: { base: [] as Array<{ rules?: TRulesRecord }> },
}));

vi.mock('@ladamczyk/qoq-eslint-v9-ts', () => ({ configs }));

// In this monorepo every qoq-eslint-v9-* template is a real symlinked peer
// dependency, so importing one actually loads the full ESLint toolchain (slow and
// flaky under suite load). Mock this template to reject so the load-failure branch
// is exercised deterministically without touching the real package.
vi.mock('@ladamczyk/qoq-eslint-v9-js-react', () => {
  throw new Error('not installed');
});

const baseOptions: IExecutorOptions = {
  output: 'report-out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const writes: string[] = [];

const withRawConfig = (rawConfig: QoqConfig, silent = false) =>
  new BasicExecutor({ ...dummyModulesConfig, rawConfig }, silent, true);

describe('BasicExecutor', () => {
  beforeEach(() => {
    writes.length = 0;
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      writes.push(String(chunk));

      return true;
    });
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(console, 'time').mockImplementation(() => undefined);
    vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
    configs.base = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getName', () => {
    it('should return the capitalized command name', () => {
      expect(new BasicExecutor(dummyModulesConfig, true, true).getName()).toBe('Selfcheck');
    });
  });

  describe('run', () => {
    it('should hand over redundancies instead of printing them', async () => {
      const executor = withRawConfig({ jscpd: { threshold: 2 } });

      const outcome = await executor.runTool(baseOptions, undefined, {});

      expect(outcome.status).toBe('done');
      expect(writes.join('')).toBe('');
      expect(executor.getWarnings()).toStrictEqual({
        lines: ['jscpd.threshold = 2 — matches the tool default'],
        hasRemovedEntries: false,
      });
    });

    it('should not warn for a clean config', async () => {
      const executor = withRawConfig({
        periodic: { every: 7, tools: ['outdated'] },
        jscpd: { threshold: 5 },
      });

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.OK);
      expect(executor.getWarnings()).toStrictEqual({ lines: [], hasRemovedEntries: false });
    });

    it('should warn about entries that match a tool default', async () => {
      const executor = withRawConfig({
        periodic: { every: 14, tools: ['outdated'] },
        jscpd: { threshold: 2 },
      });

      await executor.run(baseOptions);

      expect(executor.getWarnings()).toStrictEqual({
        lines: [
          'periodic.every = 14 — matches the tool default',
          'jscpd.threshold = 2 — matches the tool default',
        ],
        hasRemovedEntries: false,
      });
    });

    it('should hand over a removed key', async () => {
      const executor = withRawConfig({ npm: { checkOutdatedEvery: 3 } } as unknown as QoqConfig);

      await executor.run(baseOptions);

      expect(executor.getWarnings()).toStrictEqual({
        lines: ["npm — removed, use periodic.tools: ['outdated']"],
        hasRemovedEntries: true,
      });
    });

    it('should hand over the default period', async () => {
      const executor = withRawConfig({ periodic: { every: 14, tools: ['outdated'] } });

      await executor.run(baseOptions);

      expect(executor.getWarnings()).toStrictEqual({
        lines: ['periodic.every = 14 — matches the tool default'],
        hasRemovedEntries: false,
      });
    });

    it('should have no warnings without a raw config', async () => {
      const executor = new BasicExecutor(dummyModulesConfig, true, true);

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.OK);
      expect(executor.getWarnings()).toStrictEqual({ lines: [], hasRemovedEntries: false });
    });

    it('should not warn about an optional tool activation key (skillslint.path)', async () => {
      const executor = withRawConfig({ skillslint: { path: './skills' } });

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.OK);
      expect(executor.getWarnings()).toStrictEqual({ lines: [], hasRemovedEntries: false });
    });

    it('should name the template that already sets a rule', async () => {
      configs.base = [{ rules: { 'no-console': 'off' } }];
      const executor = withRawConfig({
        lint: { configs: [{ template: 'qoq-eslint-v9-ts', rules: { 'no-console': 0 } }] },
      });

      await executor.run(baseOptions);

      expect(executor.getWarnings()).toStrictEqual({
        lines: [
          'lint.configs[0].rules.no-console = 0 — already set in qoq-eslint-v9-ts base config',
        ],
        hasRemovedEntries: false,
      });
    });

    it('should detect redundancy when a later base config layer overrides an earlier one', async () => {
      configs.base = [{ rules: { rule1: 2, rule2: 1 } }, { rules: { rule2: 2 } }];
      const executor = withRawConfig({
        lint: { configs: [{ template: 'qoq-eslint-v9-ts', rules: { rule2: 2 } }] },
      });

      await executor.run(baseOptions);

      expect(executor.getWarnings()).toStrictEqual({
        lines: ['lint.configs[0].rules.rule2 = 2 — already set in qoq-eslint-v9-ts base config'],
        hasRemovedEntries: false,
      });
    });

    it('should ignore eslint templates that cannot be resolved', async () => {
      const executor = withRawConfig({
        lint: { configs: [{ template: 'qoq-eslint-v9-js-react', rules: { 'no-console': 'off' } }] },
      });

      const result = await executor.run(baseOptions);

      expect(result).toBe(EExitCode.OK);
      expect(executor.getWarnings()).toStrictEqual({ lines: [], hasRemovedEntries: false });
    });

    it('should stay silent when silent mode is enabled but still hand over warnings', async () => {
      const executor = withRawConfig({ jscpd: { threshold: 2 } }, true);

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('done');
      expect(writes.join('')).toBe('');
      expect(executor.getWarnings().lines).toStrictEqual([
        'jscpd.threshold = 2 — matches the tool default',
      ]);
    });
  });
});
