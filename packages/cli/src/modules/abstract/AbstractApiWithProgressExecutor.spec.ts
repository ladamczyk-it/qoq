import { EExitCode } from '@ladamczyk/qoq-utils';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

import { dummyModulesConfig } from '__tests__/common.ts';

import { IExecutorOptions } from '../types.ts';

import { AbstractApiWithProgressExecutor } from './AbstractApiWithProgressExecutor.ts';

class TestProgressExecutor extends AbstractApiWithProgressExecutor {
  progressFile = 'a.ts';

  publicShowProgress(options: IExecutorOptions): boolean {
    return this.showProgress(options);
  }

  publicPrintProgress(file: string): void {
    this.printProgress(file);
  }

  publicClearProgress(): void {
    this.clearProgress();
  }

  publicFinishProgress(success: boolean): void {
    this.finishProgress(success);
  }

  protected getCommandName(): string {
    return 'apitool';
  }

  protected prepare(): Promise<void> {
    return Promise.resolve();
  }

  protected execute(): Promise<string | EExitCode> {
    this.printProgress(this.progressFile);
    this.finishProgress(true);

    return Promise.resolve(EExitCode.OK);
  }
}

// Drops colour codes only. picocolors adds them when CI is set; \x1b[K is a line clear and stays.
// @todo the colour codes are the control characters this helper exists to see through
// eslint-disable-next-line no-control-regex
const withoutColour = (written: string): string => written.replace(/\x1b\[\d+m/g, '');

const baseOptions: IExecutorOptions = {
  output: 'out',
  fix: false,
  disableCache: true,
  concurrency: 'off',
};

const originalIsTty = process.stdout.isTTY;

const setTty = (isTty: boolean): void => {
  Object.defineProperty(process.stdout, 'isTTY', { value: isTty, configurable: true });
};

describe('AbstractApiWithProgressExecutor', () => {
  let stdoutWrite: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    stdoutWrite = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setTty(originalIsTty);
  });

  describe('showProgress', () => {
    it('should be true when neither silent nor json', () => {
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      expect(executor.publicShowProgress(baseOptions)).toBe(true);
    });

    it('should be false when the executor is silent (covers --silent/--warmup)', () => {
      const executor = new TestProgressExecutor(dummyModulesConfig, true);

      expect(executor.publicShowProgress(baseOptions)).toBe(false);
    });

    it('should be false under --json, so progress never mixes into machine-readable output', () => {
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      expect(executor.publicShowProgress({ ...baseOptions, json: 'true' })).toBe(false);
    });
  });

  describe('printProgress', () => {
    it('should print a plain, newline-terminated line off a TTY', () => {
      setTty(false);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      executor.publicPrintProgress('src/a.js');

      // Asserted separately (rather than via a single 'src/a.js\n' substring match) because
      // picocolors enables ANSI coloring whenever process.env.CI is set — as GitHub Actions
      // always does — which inserts a reset code between the filename and the newline.
      const [text] = stdoutWrite.mock.calls[0] as [string];
      expect(text).toContain('src/a.js');
      expect(text.endsWith('\n')).toBe(true);
    });

    it('should overwrite the current line in place on a TTY', () => {
      setTty(true);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      executor.publicPrintProgress('src/a.js');

      const [text] = stdoutWrite.mock.calls[0] as [string];
      expect(text.startsWith('\r\x1b[K')).toBe(true);
      expect(text.endsWith('\n')).toBe(false);
    });
  });

  describe('clearProgress', () => {
    it('should clear the line on a TTY', () => {
      setTty(true);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      executor.publicClearProgress();

      expect(stdoutWrite).toHaveBeenCalledWith('\r\x1b[K');
    });

    it('should write nothing off a TTY', () => {
      setTty(false);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      executor.publicClearProgress();

      expect(stdoutWrite).not.toHaveBeenCalled();
    });
  });

  describe('runTool with a reporter', () => {
    const written = (): string =>
      (stdoutWrite.mock.calls as [string][]).map(([text]) => text).join('');

    it('should route progress to the reporter', async () => {
      setTty(true);
      const onProgress = vi.fn();
      const executor = new TestProgressExecutor(dummyModulesConfig, false);
      executor.progressFile = 'Processing: a.ts';

      await executor.runTool(baseOptions, [], { onProgress });

      expect(onProgress).toHaveBeenCalledWith('Processing: a.ts');
      expect(written()).not.toContain('\r\x1b[K');
      expect(written()).not.toContain('done.');
    });

    it('should keep terminal progress without a reporter', async () => {
      setTty(true);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      await executor.runTool(baseOptions);

      const text = withoutColour(written());
      expect(text).toContain('\r\x1b[KProcessing: a.ts');
      expect(text).toContain('✔ Apitool done.\n');
    });

    it('should keep terminal progress when the reporter has no onProgress', async () => {
      setTty(true);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      await executor.runTool(baseOptions, [], {});

      expect(withoutColour(written())).toContain('\r\x1b[KProcessing: a.ts');
    });

    it('should drop the reporter after the run', async () => {
      setTty(true);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);
      await executor.runTool(baseOptions, [], { onProgress: vi.fn() });
      const writtenDuringRun = written();

      executor.publicPrintProgress('a.ts');

      expect(withoutColour(written().slice(writtenDuringRun.length))).toBe(
        '\r\x1b[KProcessing: a.ts'
      );
    });
  });

  describe('finishProgress', () => {
    it('should print a generic done line on success', () => {
      setTty(false);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      executor.publicFinishProgress(true);

      expect(stdoutWrite).toHaveBeenCalledWith(expect.stringContaining('Apitool done.\n'));
    });

    it('should print nothing beyond clearing the line on failure', () => {
      setTty(false);
      const executor = new TestProgressExecutor(dummyModulesConfig, false);

      executor.publicFinishProgress(false);

      expect(stdoutWrite).not.toHaveBeenCalled();
    });
  });
});
