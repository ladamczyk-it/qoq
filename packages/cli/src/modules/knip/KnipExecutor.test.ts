import { writeFileSync } from 'fs';

import { getKnipConfig } from '@ladamczyk/qoq-knip';
import { createOptions, main } from '@ladamczyk/qoq-knip/api';
import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { IExecutorOptions } from '../types.ts';

import { KnipExecutor } from './KnipExecutor.ts';

vi.mock('fs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fs')>()),
  writeFileSync: vi.fn(),
}));

vi.mock('@ladamczyk/qoq-knip', () => ({
  getKnipConfig: vi.fn(() => ({ entry: ['index.ts'], project: ['src/**'] })),
}));

const api = vi.hoisted(() => ({
  loadError: undefined as Error | undefined,
  createOptions: vi.fn(),
  main: vi.fn(),
}));

// A getter is the only way to make the dynamic import's destructuring fail on demand.
vi.mock('@ladamczyk/qoq-knip/api', () => ({
  get createOptions(): unknown {
    if (api.loadError) {
      throw api.loadError;
    }

    return api.createOptions;
  },
  main: api.main,
}));

const knipOptions = {
  cwd: '/p',
  includedIssueTypes: { exports: true },
  rules: { exports: 'error' },
};

const exportIssue = {
  type: 'exports',
  filePath: '/p/a.ts',
  symbol: 'foo',
  line: 1,
  col: 2,
};

const buildResults = (counters: Record<string, number>, hasConfigLoadErrors = false): object => ({
  counters,
  issues: counters.exports ? { exports: { 'a.ts': { foo: exportIssue } } } : {},
  hasConfigLoadErrors,
  configurationHints: [],
});

const baseOptions: IExecutorOptions = {
  output: 'out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const configWithKnip = {
  ...dummyModulesConfig,
  modules: {
    knip: {
      entry: ['index.ts'],
      project: ['src/**'],
      ignore: [],
      ignoreDependencies: [],
      ignoreBinaries: [],
      ignoreFiles: [],
      ignoreMembers: [],
      ignoreUnresolved: [],
    },
  },
};

const getWrittenConfig = (): Record<string, unknown> => {
  const [firstCall] = vi.mocked(writeFileSync).mock.calls;
  const code = firstCall?.[1] as string;

  return JSON.parse(code.slice(code.indexOf('{'), code.lastIndexOf('}') + 1)) as Record<
    string,
    unknown
  >;
};

const writtenTo = (spy: { mock: { calls: unknown[][] } }): string =>
  spy.mock.calls.map(([chunk]) => String(chunk)).join('');

let stdoutSpy: { mock: { calls: unknown[][] } };
let stderrSpy: { mock: { calls: unknown[][] } };
const stdoutText = (): string => writtenTo(stdoutSpy);
const stderrText = (): string => writtenTo(stderrSpy);

beforeEach(() => {
  stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(console, 'time').mockImplementation(() => undefined);
  vi.spyOn(console, 'timeEnd').mockImplementation(() => undefined);
  vi.mocked(createOptions).mockResolvedValue(knipOptions as never);
  vi.mocked(main).mockResolvedValue(buildResults({ exports: 0 }) as never);
});

afterEach(() => {
  api.loadError = undefined;
  vi.restoreAllMocks();
  vi.mocked(createOptions).mockReset();
  vi.mocked(main).mockReset();
  vi.mocked(writeFileSync).mockClear();
});

describe('KnipExecutor', () => {
  describe('getName', () => {
    it('should return the capitalized command name', () => {
      expect(new KnipExecutor(configWithKnip, true, true).getName()).toBe('Knip');
    });
  });

  describe('run', () => {
    it('should write the generated config', async () => {
      await new KnipExecutor(configWithKnip, true, true).run(baseOptions);

      expect(getKnipConfig).toHaveBeenCalled();
      expect(writeFileSync).toHaveBeenCalled();
    });

    it('should keep entry and project at the top level when there are no workspaces', async () => {
      await new KnipExecutor(configWithKnip, true, true).run(baseOptions);

      expect(getWrittenConfig()).toStrictEqual({ entry: ['index.ts'], project: ['src/**'] });
    });

    it('should move the root to "." and add knip.workspaces verbatim when npm has none', async () => {
      const executor = new KnipExecutor(
        {
          ...configWithKnip,
          modules: {
            knip: { ...configWithKnip.modules.knip, workspaces: { website: {} } },
          },
        },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(getWrittenConfig()).toStrictEqual({
        workspaces: {
          '.': { entry: ['index.ts'], project: ['src/**'] },
          website: {},
        },
      });
    });

    it('should merge knip.workspaces over the npm workspaces', async () => {
      const executor = new KnipExecutor(
        {
          ...configWithKnip,
          workspaces: ['packages/*'],
          modules: {
            knip: {
              ...configWithKnip.modules.knip,
              workspaces: { website: { ignoreDependencies: ['left-pad'] } },
            },
          },
        },
        true,
        true
      );

      await executor.run(baseOptions);

      expect(getWrittenConfig()).toStrictEqual({
        workspaces: {
          'packages/*': { entry: ['index.ts'], project: ['src/**'] },
          website: { ignoreDependencies: ['left-pad'] },
        },
      });
    });

    it('should crash when config generation throws', async () => {
      vi.mocked(getKnipConfig).mockImplementationOnce(() => {
        throw new Error('boom');
      });
      const exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      const executor = new KnipExecutor(configWithKnip, true, true);

      const outcome = await executor.runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
      expect(outcome.reason).toMatch(/^Can't load Knip package config!/);
      expect(exitMock).not.toHaveBeenCalled();
    });
  });
});

const lastCreateArgs = (): Record<string, unknown> => {
  const [firstCall] = vi.mocked(createOptions).mock.calls;
  if (!firstCall) {
    throw new Error('createOptions was not called');
  }
  return (firstCall[0] as { args: Record<string, unknown> }).args;
};

describe('KnipExecutor knip run', () => {
  describe('knip arguments', () => {
    const lastArgs = lastCreateArgs;

    it('passes the generated config and cache to createOptions', async () => {
      await new KnipExecutor(configWithKnip, true, true).run({
        ...baseOptions,
        disableCache: false,
      });

      expect(vi.mocked(createOptions).mock.calls[0]?.[0]).toStrictEqual({
        args: {
          config: expect.stringMatching(/^\/.*bin\/knip\.config\.[mc]js$/) as string,
          exclude: ['enumMembers'],
          'no-config-hints': true,
          production: undefined,
          cache: true,
          'cache-location': KnipExecutor.CACHE_PATH,
          'no-progress': false,
        },
      });
    });

    it('maps run options onto knip args', async () => {
      await new KnipExecutor(configWithKnip, true, true).run({
        ...baseOptions,
        production: true,
        disableCache: true,
        json: 'true',
      });

      expect(lastArgs()).toMatchObject({ production: true, cache: false, 'no-progress': true });
    });

    it('never enables knip fixes', async () => {
      await new KnipExecutor(configWithKnip, true, true).run({ ...baseOptions, fix: true });

      const call = vi.mocked(createOptions).mock.calls[0]?.[0] as Record<string, unknown>;
      expect(lastArgs()).not.toHaveProperty('fix');
      expect(lastArgs()).not.toHaveProperty('fix-type');
      expect(lastArgs()).not.toHaveProperty('allow-remove-files');
      expect(call).not.toHaveProperty('isFix');
    });
  });

  describe('results', () => {
    it('fails on error-severity issues', async () => {
      vi.mocked(main).mockResolvedValue(buildResults({ exports: 1 }) as never);

      const code = await new KnipExecutor(configWithKnip, true, true).run(baseOptions);

      expect(code).toBe(EExitCode.ERROR);
      expect(stdoutText()).toContain('Unused exports (1)');
    });

    it('passes on warn-only issues', async () => {
      vi.mocked(createOptions).mockResolvedValue({
        ...knipOptions,
        rules: { exports: 'warn' },
      } as never);
      vi.mocked(main).mockResolvedValue(buildResults({ exports: 1 }) as never);

      const code = await new KnipExecutor(configWithKnip, true, true).run(baseOptions);

      expect(code).toBe(EExitCode.OK);
      expect(stdoutText()).not.toContain('Unused exports');
    });

    it('should print issues and hints beside the JSON report', async () => {
      vi.mocked(createOptions).mockResolvedValue({
        ...knipOptions,
        isDisableConfigHints: false,
      } as never);
      vi.mocked(main).mockResolvedValue({
        ...buildResults({ exports: 1 }),
        configurationHints: [{ type: 'ignoreDependencies', identifier: 'lodash', filePath: 'a' }],
      } as never);

      await new KnipExecutor(configWithKnip, true, true).run({ ...baseOptions, json: 'true' });

      const call = vi.mocked(writeFileSync).mock.calls.at(-1);
      expect(call).toBeDefined();
      const [path, report] = call as [string, string];
      expect(path).toBe('out/knip-report.json');
      expect(JSON.parse(report)).toStrictEqual({
        issues: [{ file: 'a.ts', exports: [{ name: 'foo', line: 1, col: 2 }] }],
        suppressed: [],
      });
      expect(stdoutText()).toMatch(/Unused exports \(1\)[\s\S]*Configuration hints \(1\)/);
    });
  });

  describe('config hints', () => {
    const hintResults = {
      counters: { exports: 0 },
      issues: {},
      hasConfigLoadErrors: false,
      configurationHints: [
        { type: 'ignoreDependencies', identifier: 'lodash', filePath: '/p/package.json' },
      ],
    };
    const hintOptions = { ...knipOptions, isDisableConfigHints: false };
    const hintsArg = (): unknown => lastCreateArgs()['no-config-hints'];

    it('shows config hints with --config-hints', async () => {
      await new KnipExecutor(configWithKnip, true, true).run({ ...baseOptions, configHints: true });

      expect(hintsArg()).toBe(false);
    });

    it('hides config hints when configHints is false', async () => {
      await new KnipExecutor(configWithKnip, true, true).run({
        ...baseOptions,
        configHints: false,
      });

      expect(hintsArg()).toBe(true);
    });

    it('hints never fail the run, under --json too', async () => {
      vi.mocked(createOptions).mockResolvedValue(hintOptions as never);
      vi.mocked(main).mockResolvedValue(hintResults as never);

      const code = await new KnipExecutor(configWithKnip, true, true).run({
        ...baseOptions,
        configHints: true,
      });

      expect(code).toBe(EExitCode.OK);
      expect(stdoutText()).toContain('Configuration hints (1)');

      stdoutSpy.mock.calls.length = 0;
      const jsonCode = await new KnipExecutor(configWithKnip, true, true).run({
        ...baseOptions,
        configHints: true,
        json: 'true',
      });

      expect(jsonCode).toBe(EExitCode.OK);
      expect(stdoutText()).toContain('Configuration hints (1)');
    });
  });

  describe('failures', () => {
    let exitMock: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      exitMock = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    });

    it("crashes with knip's message when knip throws", async () => {
      vi.mocked(createOptions).mockRejectedValue(
        new Error('Unable to find x', { cause: new Error('y') })
      );

      const outcome = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
      expect(outcome.reason).toMatch(/^Can't load Knip package config! Unable to find x/);
      expect(stderrText()).toContain("Can't load Knip package config! Unable to find x Caused by:");
      expect(stderrText()).not.toContain('Unknown error!');
      expect(exitMock).not.toHaveBeenCalled();
    });

    it('crashes when the api subpath is missing', async () => {
      api.loadError = new Error('Cannot find package');

      const outcome = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);

      expect(outcome.status).toBe('crashed');
      expect(stderrText()).toContain("Can't load Knip package config! Cannot find package");
    });

    it('reports findings then crashes on config load errors', async () => {
      vi.mocked(main).mockResolvedValue(buildResults({ exports: 1 }, true) as never);

      const outcome = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);

      expect(stdoutText()).toContain('Unused exports (1)');
      expect(outcome.status).toBe('crashed');
    });

    it('should crash when config generation throws', async () => {
      vi.mocked(getKnipConfig).mockImplementationOnce(() => {
        throw new Error('boom');
      });

      const outcome = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);

      expect(stderrText()).toContain("Can't load Knip package config! boom");
      expect(outcome.status).toBe('crashed');
    });
  });

  describe('unhandled rejections', () => {
    it('guards unhandled rejections only while knip runs', async () => {
      const uncaught = vi.fn();
      process.on('uncaughtException', uncaught);
      const before = process.listeners('unhandledRejection');
      vi.mocked(main).mockImplementation(
        () =>
          new Promise((resolve) => {
            setImmediate(() => {
              const ours = process
                .listeners('unhandledRejection')
                .filter((l) => !before.includes(l));
              for (const listener of ours) {
                (listener as (reason: unknown) => void)(new Error('late failure'));
              }

              resolve(buildResults({ exports: 0 }) as never);
            });
          })
      );

      const outcome = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);
      await new Promise((resolve) => {
        setImmediate(resolve);
      });
      process.off('uncaughtException', uncaught);

      expect(outcome.status).toBe('crashed');
      expect(outcome.reason).toContain('late failure');
      expect(uncaught).not.toHaveBeenCalled();
      expect(process.listeners('unhandledRejection')).toStrictEqual(before);
    });
  });

  describe('metric', () => {
    it('reports the error-issue count as its metric', async () => {
      vi.mocked(main).mockResolvedValue(buildResults({ exports: 1 }) as never);

      const failing = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);

      expect(failing).toMatchObject({ status: 'findings', metric: '1 issues' });

      vi.mocked(createOptions).mockResolvedValue({
        ...knipOptions,
        rules: { exports: 'warn' },
      } as never);

      const warnOnly = await new KnipExecutor(configWithKnip, true, true).runTool(baseOptions);

      expect(warnOnly).toMatchObject({ status: 'done', metric: '0 issues' });
    });
  });
});

describe('KnipExecutor success line', () => {
  it('should say so when nothing was found', async () => {
    await new KnipExecutor(configWithKnip, true, true).run(baseOptions);

    expect(stdoutText()).toBe('✂️  Excellent, Knip found no issues.\n');
  });

  it("should not claim a clean run when it isn't one", async () => {
    const success = 'Excellent, Knip found no issues.';

    vi.mocked(main).mockResolvedValue(buildResults({ exports: 1 }) as never);
    await new KnipExecutor(configWithKnip, true, true).run(baseOptions);
    expect(stdoutText()).not.toContain(success);

    vi.mocked(createOptions).mockResolvedValue({
      ...knipOptions,
      isDisableConfigHints: false,
    } as never);
    vi.mocked(main).mockResolvedValue({
      ...buildResults({ exports: 0 }),
      configurationHints: [{ type: 'entry-empty', workspaceName: '.', identifier: 'x' }],
    } as never);
    await new KnipExecutor(configWithKnip, true, true).run({ ...baseOptions, configHints: true });
    expect(stdoutText()).not.toContain(success);

    vi.mocked(main).mockResolvedValue(buildResults({ exports: 0 }, true) as never);
    await new KnipExecutor(configWithKnip, true, true).run(baseOptions);
    expect(stdoutText()).not.toContain(success);
  });
});
