import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { validate } from '@ladamczyk/structurelint';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installPackages } from '../helpers/packages.ts';

import { initFromAnswers } from './index.ts';

import type { IStructureConfig } from '@ladamczyk/structurelint';

vi.mock('@ladamczyk/qoq-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ladamczyk/qoq-utils')>()),
  executeCommand: vi.fn(),
}));
vi.mock('../helpers/packages.ts', () => ({ installPackages: vi.fn() }));

interface IReport {
  error?: string;
  questions: { key: string; default: unknown }[];
  config: Record<string, unknown>;
  writes: string[];
}

describe('initFromAnswers', () => {
  const originalCwd = process.cwd();
  let projectDir: string;
  let output: string;

  const read = (file: string): string => readFileSync(join(projectDir, file), 'utf-8');
  const has = (file: string): boolean => existsSync(join(projectDir, file));
  const report = (): IReport => JSON.parse(output) as IReport;
  const answer = (answers: Record<string, unknown>): string => {
    writeFileSync(join(projectDir, 'answers.json'), JSON.stringify(answers));

    return 'answers.json';
  };

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), 'qoq-answers-'));
    process.chdir(projectDir);
    writeFileSync(
      'package.json',
      '{\n    "type": "module",\n    "scripts": {\n        "qoq:fix": "mine"\n    }\n}\n'
    );
    output = '';
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      output += String(chunk);

      return true;
    });
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    process.exitCode = 0;
    process.chdir(originalCwd);
    rmSync(projectDir, { recursive: true, force: true });
  });

  it('reports every question and writes nothing on a dry run', async () => {
    writeFileSync('eslint.config.js', 'old');

    await initFromAnswers(undefined, { dryRun: true });

    const { questions, writes } = report();

    expect(questions.map(({ key }) => key)).toContain('qoq-eslint-v9-js.files');
    expect(writes).toContain('./eslint.config.js');
    expect(read('eslint.config.js')).toBe('old');
    expect(has('qoq.config.js')).toBe(false);
    expect(read('package.json')).not.toContain('qoq:check');
    expect(installPackages).not.toHaveBeenCalled();
  });

  it('follows the conditions an answer opens', async () => {
    await initFromAnswers(undefined, {
      dryRun: true,
      answers: answer({ structurelint: true, structurelintRoot: 'lib' }),
    });

    expect(report().config.structurelint).toMatchObject({ structureRoot: 'lib' });
  });

  it('writes a Structurelint block the run accepts on any tree', async () => {
    mkdirSync('src/Deep_Dir', { recursive: true });
    writeFileSync('src/Deep_Dir/.hidden', '');
    writeFileSync('Makefile', '');

    await initFromAnswers(undefined, { dryRun: true, answers: answer({ structurelint: true }) });

    const { structureRoot, ...layout } = report().config.structurelint as IStructureConfig & {
      structureRoot: string;
    };

    expect(validate(structureRoot, layout, projectDir)).toStrictEqual([]);
  });

  it('writes the config and adds only the missing scripts when applying', async () => {
    await initFromAnswers(undefined, { answers: answer({ formatEngine: 'prettier' }) });

    expect(read('qoq.config.js')).toContain('"format":{"engine":"prettier"}');
    expect(read('qoq.config.js')).not.toContain('stats');
    expect(read('package.json')).toContain('        "qoq:check": "qoq --check"');
    expect(read('package.json')).toContain('"qoq:fix": "mine"');
    expect(installPackages).toHaveBeenCalledOnce();
  });

  it.each([
    ['a value outside the choices', { lintEngine: 'biome' }, 'Invalid answer for "lintEngine"'],
    ['a key no question has', { lintEngin: 'oxlint' }, 'No question matches: lintEngin'],
  ])('writes nothing for %s', async (_name, answers, error) => {
    await initFromAnswers(undefined, { answers: answer(answers) });

    expect(report().error).toContain(error);
    expect(process.exitCode).not.toBe(0);
    expect(has('qoq.config.js')).toBe(false);
    expect(has('eslint.config.js')).toBe(false);
  });

  it('never rewrites a config that exists', async () => {
    writeFileSync('qoq.config.js', 'export default { /* @todo keep */ };');

    await initFromAnswers(undefined, { answers: answer({}) });

    expect(report().error).toContain('edit it in place');
    expect(read('qoq.config.js')).toContain('@todo keep');
  });
});
