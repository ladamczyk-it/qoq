import { mkdirSync } from 'fs';
import { join } from 'path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { camelFlags, cli } from './index.ts';
import { execute, getConfig, initConfig, loadUserConfig, scan } from './modules/index.ts';
import { readLastRun, readToolLog } from './modules/runner/logStore.ts';
import { selectTool } from './modules/runner/toolRegistry.ts';

import type { MockInstance } from 'vitest';

vi.mock('@npmcli/package-json/lib/read-package', () => ({
  readPackage: vi.fn().mockResolvedValue({ workspaces: ['packages/*'] }),
}));

vi.mock('./helpers/paths.ts', () => ({
  resolveCliRelativePath: (path: string): string => `./resolved${path}`,
  toPosix: (path: string): string => path.replaceAll('\\', '/'),
}));

vi.mock('fs', () => ({
  existsSync: vi.fn().mockReturnValue(true),
  mkdirSync: vi.fn(),
}));

const dummyConfig = { srcPath: '', configType: 'esm', modules: {}, configPaths: {} };

vi.mock('./modules/index.ts', () => ({
  getConfig: vi.fn(),
  initConfig: vi.fn(),
  execute: vi.fn(),
  loadUserConfig: vi.fn(),
  scan: vi.fn(),
}));

vi.mock('./modules/runner/logStore.ts', () => ({
  readLastRun: vi.fn(),
  readToolLog: vi.fn(),
}));

const run = async (...argv: string[]): Promise<void> => {
  cli.parse(camelFlags(['node', 'qoq', ...argv]), { run: false });

  await cli.runMatchedCommand();
};

describe('cli', () => {
  beforeEach(() => {
    // GitHub Actions sets CI=true, which flips getConfig/silent defaults.
    vi.stubEnv('CI', undefined);
    vi.mocked(getConfig).mockResolvedValue(dummyConfig as never);
    vi.mocked(execute).mockResolvedValue(undefined);
    vi.mocked(scan).mockResolvedValue(undefined);
    vi.mocked(initConfig).mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    cli.unsetMatchedCommand();
  });

  it('should register the default and staged commands', () => {
    const names = cli.commands.map((command) => command.name);

    // cac exposes the catch-all default command under an empty name.
    expect(names).toContain('');
    expect(names).toContain('staged');
    expect(names).toContain('scan');
    expect(names).toContain('config');
  });

  describe('default command', () => {
    it('should load the config and run every tool when no flags are passed', async () => {
      await run();

      expect(getConfig).toHaveBeenCalledWith(['packages/*'], false);
      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ fix: false, disableCache: false, concurrency: 'auto' }),
        undefined,
        undefined
      );
    });

    it('should skip the setup wizard when --warmup is passed', async () => {
      await run('--warmup');

      expect(getConfig).toHaveBeenCalledWith(['packages/*'], true);
    });

    it('should scaffold a config and skip execution when --init is passed', async () => {
      await run('--init');

      expect(initConfig).toHaveBeenCalledWith(['packages/*']);
      expect(getConfig).not.toHaveBeenCalled();
      expect(execute).not.toHaveBeenCalled();
    });

    it('should forward positional tool names to execute', async () => {
      await run('lint', 'format');

      expect(execute).toHaveBeenCalledWith(dummyConfig, expect.anything(), undefined, [
        'lint',
        'format',
      ]);
    });

    it('should map --fix and --disable-cache flags onto the executor options', async () => {
      await run('--fix', '--disable-cache');

      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ fix: true, disableCache: true }),
        undefined,
        undefined
      );
    });

    it('should forward skip flags to execute', async () => {
      await run(
        '--skip-outdated',
        '--skip-lint',
        '--skip-stylelint',
        '--skip-skillslint',
        '--skip-justify-disable'
      );

      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({
          skipOutdated: true,
          skipLint: true,
          skipStylelint: true,
          skipSkillslint: true,
          skipJustifyDisable: true,
        }),
        undefined,
        undefined
      );
    });

    it('should not force silent when CI is unset', async () => {
      vi.stubEnv('CI', undefined);

      await run();

      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ silent: false }),
        undefined,
        undefined
      );
    });

    it('should not imply silent from CI=true', async () => {
      vi.stubEnv('CI', 'true');

      await run();

      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ silent: false, ci: true }),
        undefined,
        undefined
      );
    });

    it('should create a nested report directory', async () => {
      await run('--json', '--output', 'a/b/c');

      expect(mkdirSync).toHaveBeenCalledWith('a/b/c', { recursive: true });
    });

    it('should skip the setup wizard when CI=true', async () => {
      vi.stubEnv('CI', 'true');

      await run();

      expect(getConfig).toHaveBeenCalledWith(['packages/*'], true);
    });
  });

  describe('staged command', () => {
    it('should read the staged config and forward the file list to execute', async () => {
      await run('staged', 'src/a.ts', 'src/b.ts');

      expect(getConfig).toHaveBeenCalledWith(['packages/*'], true);
      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ fix: false, disableCache: false, concurrency: 'auto' }),
        ['src/a.ts', 'src/b.ts']
      );
    });

    it('should say there is nothing to check and run no tool when no files are given', async () => {
      const stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

      await run('staged');

      expect(stdoutWrite).toHaveBeenCalledWith(expect.stringContaining('No files given'));
      expect(getConfig).not.toHaveBeenCalled();
      expect(execute).not.toHaveBeenCalled();
      expect(process.exitCode).toBeUndefined();

      stdoutWrite.mockRestore();
    });

    it('should keep the first file when a boolean flag precedes the list', async () => {
      await run('staged', '--skip-knip', '--skip-justify-disable', 'src/a.ts', 'src/b.ts');

      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ skipKnip: true, skipJustifyDisable: true }),
        ['src/a.ts', 'src/b.ts']
      );
    });

    it('should turn absolute paths into cwd-relative ones', async () => {
      await run('staged', join(process.cwd(), 'src', 'a.ts'));

      expect(execute).toHaveBeenCalledWith(dummyConfig, expect.anything(), ['src/a.ts']);
    });

    it('should create the --output directory under --json', async () => {
      await run('staged', '--json', '--output', 'out/nested', 'src/a.ts');

      expect(mkdirSync).toHaveBeenCalledWith('out/nested', { recursive: true });
    });

    it('should not imply silent from CI=true', async () => {
      vi.stubEnv('CI', 'true');

      await run('staged', 'src/a.ts');

      expect(execute).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ silent: false, ci: true }),
        ['src/a.ts']
      );
    });
  });

  describe('scan command', () => {
    it('should load the config without the wizard and call scan, never execute', async () => {
      await run('scan');

      expect(getConfig).toHaveBeenCalledWith(undefined, true);
      expect(scan).toHaveBeenCalledOnce();
      expect(execute).not.toHaveBeenCalled();
    });

    it('should pass --timeout as a number and --production and --graph in the options', async () => {
      await run('scan', '--timeout', '3000', '--production', '--graph');

      expect(scan).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ production: true, graph: true }),
        3000
      );
    });

    it('should create the --output directory recursively under --json', async () => {
      await run('scan', '--json', '--output', 'out/nested');

      expect(mkdirSync).toHaveBeenCalledWith('out/nested', { recursive: true });
    });

    it('should not create a directory without --json', async () => {
      await run('scan');

      expect(mkdirSync).not.toHaveBeenCalled();
    });

    it('should not imply silent from CI=true', async () => {
      vi.stubEnv('CI', 'true');

      await run('scan');

      expect(scan).toHaveBeenCalledWith(
        dummyConfig,
        expect.objectContaining({ silent: false }),
        undefined
      );
    });

    it('should not be called by the default or staged commands', async () => {
      await run('--check');
      await run('staged', 'a.ts');

      expect(scan).not.toHaveBeenCalled();
    });
  });
});

describe('cli concurrency flag', () => {
  beforeEach(() => {
    vi.stubEnv('CI', undefined);
    vi.mocked(getConfig).mockResolvedValue(dummyConfig as never);
    vi.mocked(execute).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    cli.unsetMatchedCommand();
  });

  it('should default concurrency to auto', async () => {
    await run('--check');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ concurrency: 'auto' }),
      undefined,
      undefined
    );
  });

  it.each([
    ['3', 3],
    ['off', 'off'],
    ['1', 'off'],
  ])('should pass the parsed concurrency (--concurrency %s)', async (flag, expected) => {
    await run('--concurrency', flag);

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ concurrency: expected }),
      undefined,
      undefined
    );
  });

  it.each([
    ['3', 3],
    ['off', 'off'],
    ['1', 'off'],
  ])('should pass the parsed staged concurrency (--concurrency %s)', async (flag, expected) => {
    await run('staged', '--concurrency', flag, 'src/a.ts');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ concurrency: expected }),
      ['src/a.ts']
    );
  });

  it('should reject an invalid default-command concurrency before running', async () => {
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    await run('--concurrency', '0');

    expect(stderrWrite).toHaveBeenCalledWith(
      'Invalid --concurrency value: 0. Use auto, off or a positive integer.\n'
    );
    expect(process.exitCode).toBe(2);
    expect(getConfig).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();

    stderrWrite.mockRestore();
    process.exitCode = undefined;
  });

  it('should reject an invalid staged concurrency before running', async () => {
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    await run('staged', '--concurrency', 'abc', 'src/a.ts');

    expect(stderrWrite).toHaveBeenCalledWith(
      'Invalid --concurrency value: "abc". Use auto, off or a positive integer.\n'
    );
    expect(process.exitCode).toBe(2);
    expect(getConfig).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();

    stderrWrite.mockRestore();
    process.exitCode = undefined;
  });
});

describe('cli config command', () => {
  afterEach(() => {
    vi.clearAllMocks();
    cli.unsetMatchedCommand();
  });

  it('should print the user config as one JSON line, never the wizard or a run', async () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    vi.mocked(loadUserConfig).mockResolvedValue({
      filepath: '/p/qoq.config.ts',
      config: { future: { unstable_skill_docs: true } },
    });

    await run('config', '--json');

    expect(write).toHaveBeenCalledWith(
      '{"filepath":"/p/qoq.config.ts","config":{"future":{"unstable_skill_docs":true}}}\n'
    );
    expect(getConfig).not.toHaveBeenCalled();
    expect(initConfig).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    write.mockRestore();
  });
});

describe('cli periodic flags', () => {
  beforeEach(() => {
    vi.mocked(getConfig).mockResolvedValue(dummyConfig as never);
    vi.mocked(execute).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
    cli.unsetMatchedCommand();
    process.exitCode = undefined;
  });

  it('should parse --skip-outdated on the default command', async () => {
    await run('--check', '--skip-outdated');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ skipOutdated: true }),
      undefined,
      undefined
    );
  });

  it('should accept --skip-outdated on staged', async () => {
    await run('staged', '--skip-outdated', 'a.ts');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ skipOutdated: true }),
      ['a.ts']
    );
  });

  it('parses the new skip flags', async () => {
    await run('--check', '--skip-check-engine', '--skip-check-target');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ skipCheckEngine: true, skipCheckTarget: true }),
      undefined,
      undefined
    );
  });

  it('accepts --skip-check-target on staged', async () => {
    await run('staged', '--skip-check-target', 'a.ts');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ skipCheckTarget: true }),
      ['a.ts']
    );
  });

  it('should refuse --skip-npm with a pointer to --skip-outdated and run nothing', async () => {
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    await run('--check', '--skip-npm');

    expect(stderrWrite).toHaveBeenCalledWith('`--skip-npm` was removed: use `--skip-outdated`.\n');
    expect(process.exitCode).toBe(2);
    expect(execute).not.toHaveBeenCalled();

    stderrWrite.mockRestore();
  });

  it('lists no npm skip flag in llms.txt', async () => {
    const fs = await vi.importActual<typeof import('fs')>('fs');
    const llms = fs.readFileSync(
      new URL('../../../website/static/llms.txt', import.meta.url),
      'utf-8'
    );

    expect(llms).not.toMatch(/--skip-npm|--skip-<tool>` \(npm\b/);
  });

  it('should skip the format tool under --check --skip-format', async () => {
    await run('--check', '--skip-format');

    const [, options] = vi.mocked(execute).mock.calls[0]!;

    expect(selectTool('format', dummyConfig as never, options)).toBe('skipped by flag');
  });

  it.each([[['--skip-prettier']], [['staged', '--skip-prettier', 'a.ts']]])(
    'should refuse the removed flag in %j and run nothing',
    async (argv) => {
      const stderrWrite = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

      await run(...argv);

      expect(stderrWrite).toHaveBeenCalledWith(
        '`--skip-prettier` was removed: use `--skip-format`.\n'
      );
      expect(process.exitCode).toBe(2);
      expect(execute).not.toHaveBeenCalled();

      stderrWrite.mockRestore();
    }
  );

  it.each([[['--skip-eslint']], [['staged', '--skip-eslint', 'a.ts']]])(
    'should refuse the removed flag in %j and run nothing',
    async (argv) => {
      const stderrWrite = vi.spyOn(process.stderr, 'write').mockReturnValue(true);

      await run(...argv);

      expect(stderrWrite).toHaveBeenCalledWith('`--skip-eslint` was removed: use `--skip-lint`.\n');
      expect(process.exitCode).toBe(2);
      expect(execute).not.toHaveBeenCalled();

      stderrWrite.mockRestore();
    }
  );

  it('should refuse the prettier tool name with a rename hint', async () => {
    const stderrWrite = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    const actual = await vi.importActual<typeof import('./modules/index.ts')>('./modules/index.ts');
    vi.mocked(execute).mockImplementationOnce(actual.execute);

    await run('prettier');

    expect(stderrWrite).toHaveBeenCalledWith(
      expect.stringContaining('Unknown tool "prettier". Per-run tools: knip, format,')
    );
    expect(stderrWrite).toHaveBeenCalledWith(
      expect.stringContaining('`prettier` was renamed to `format`.')
    );
    expect(process.exitCode).toBe(2);

    stderrWrite.mockRestore();
  });

  it('should pass a periodic tool name through as a positional', async () => {
    await run('outdated', '--json');

    expect(execute).toHaveBeenCalledWith(
      dummyConfig,
      expect.objectContaining({ json: true }),
      undefined,
      ['outdated']
    );
  });
});

describe('--config-hints', () => {
  it('should set configHints when passed', () => {
    const { options } = cli.parse(camelFlags(['node', 'qoq', '--config-hints']), {
      run: false,
    });

    expect(options.configHints).toBe(true);
  });

  it('should leave configHints unset when absent', () => {
    const { options } = cli.parse(camelFlags(['node', 'qoq']), { run: false });

    expect(options.configHints).toBeUndefined();
  });

  it('should keep the file after it as a positional', () => {
    const { args } = cli.parse(camelFlags(['node', 'qoq', 'staged', '--config-hints', 'a.ts']), {
      run: false,
    });

    expect(args).toStrictEqual(['a.ts']);
  });
});

describe('logs command', () => {
  let stdout: MockInstance<typeof process.stdout.write>;
  let stderr: MockInstance<typeof process.stderr.write>;

  beforeEach(() => {
    stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  });

  afterEach(() => {
    process.exitCode = undefined;
    vi.restoreAllMocks();
    vi.clearAllMocks();
    cli.unsetMatchedCommand();
  });

  it("should print a tool's log", async () => {
    vi.mocked(readToolLog).mockReturnValue('out\n');

    await run('logs', 'lint');

    expect(readToolLog).toHaveBeenCalledExactlyOnceWith('lint');
    expect(stdout).toHaveBeenCalledExactlyOnceWith('out\n');
    expect(stderr).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  it('should refuse an unknown tool', async () => {
    vi.mocked(readToolLog).mockReturnValue(null);

    await run('logs', '../../package.json');

    expect(readToolLog).toHaveBeenCalledExactlyOnceWith('../../package.json');
    expect(stderr).toHaveBeenCalledExactlyOnceWith(
      'No log for "../../package.json". Known tools: knip, format, lint, stylelint, jscpd, structurelint, skillslint, justify-disable, outdated, check-engine, check-target.\n'
    );
    expect(stdout).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it("should list the last run's logs", async () => {
    vi.mocked(readLastRun).mockReturnValue({
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: 1,
      wallDurationMs: 2100,
      sumToolDurationMs: 3100,
      tools: [
        {
          tool: 'lint',
          displayName: 'ESLint',
          status: 'done',
          durationMs: 1200,
          metric: '0 findings',
          hasLog: true,
        },
        {
          tool: 'format',
          displayName: 'Format',
          status: 'skipped',
          durationMs: 0,
          reason: '--skip-format',
          hasLog: false,
        },
        { tool: 'knip', displayName: 'Knip', status: 'findings', durationMs: 1900, hasLog: true },
      ],
    });

    await run('logs');

    expect(stdout).toHaveBeenCalledExactlyOnceWith(
      'Last run: 2026-12-18T10:00:00.000Z · 2.1s · exit code 1\nESLint — done 0 findings (1.2s)\nKnip — findings (1.9s)\n'
    );
    expect(process.exitCode).toBeUndefined();
  });

  it('should say when there are no logs', async () => {
    vi.mocked(readLastRun).mockReturnValue(null);

    await run('logs');

    expect(stdout).toHaveBeenCalledExactlyOnceWith('No logs found. Run qoq first.\n');
    expect(process.exitCode).toBeUndefined();
  });

  it('should say when a tool printed nothing in the last run', async () => {
    vi.mocked(readToolLog).mockReturnValue(null);
    vi.mocked(readLastRun).mockReturnValue({
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: 0,
      wallDurationMs: 2100,
      sumToolDurationMs: 3100,
      tools: [
        {
          tool: 'knip',
          displayName: 'Knip',
          status: 'done',
          durationMs: 1900,
          metric: '0 issues',
          hasLog: false,
        },
      ],
    });

    await run('logs', 'knip');

    expect(stdout).toHaveBeenCalledExactlyOnceWith(
      'Knip — done 0 issues (1.9s)\nKnip printed nothing in the last run.\n'
    );
    expect(stderr).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });

  it('should refuse a tool without a log or a last run', async () => {
    vi.mocked(readToolLog).mockReturnValue(null);
    const known = (tool: string) => `No log for "${tool}". Known tools: knip,`;
    vi.mocked(readLastRun).mockReturnValue(null);

    await run('logs', 'knip');

    expect(stderr).toHaveBeenLastCalledWith(expect.stringContaining(known('knip')));
    expect(process.exitCode).toBe(1);

    process.exitCode = undefined;
    vi.mocked(readLastRun).mockReturnValue({
      timestamp: '2026-12-18T10:00:00.000Z',
      exitCode: 0,
      wallDurationMs: 1,
      sumToolDurationMs: 1,
      tools: [
        { tool: 'lint', displayName: 'ESLint', status: 'done', durationMs: 1, hasLog: false },
      ],
    });

    await run('logs', 'knip');

    expect(stderr).toHaveBeenLastCalledWith(expect.stringContaining(known('knip')));
    expect(stdout).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
  });

  it('should print an empty log as nothing added', async () => {
    vi.mocked(readToolLog).mockReturnValue('');

    await run('logs', 'knip');

    expect(stdout).toHaveBeenCalledExactlyOnceWith('');
    expect(process.exitCode).toBeUndefined();
  });

  it('should register logs without running tools', async () => {
    vi.mocked(readLastRun).mockReturnValue(null);
    vi.mocked(readToolLog).mockReturnValue('out\n');

    await run('logs');
    await run('logs', 'lint');

    expect(cli.commands.map((command) => command.name)).toContain('logs');
    expect(getConfig).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
  });
});
