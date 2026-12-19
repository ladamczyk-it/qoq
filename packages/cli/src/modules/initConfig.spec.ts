import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initConfig } from './index.ts';

const answers = vi.hoisted((): Record<string, unknown> => ({
  srcPath: './src',
  configType: 'ESM',
  periodicTools: [],
  knipEntry: [],
  knipProject: [],
  knipIgnore: [],
  knipIgnoreDependencies: [],
  knipIgnoreBinaries: [],
  knipIgnoreFiles: [],
  knipIgnoreMembers: [],
  knipIgnoreUnresolved: [],
  prettierPackage: 'qoq-prettier',
  otherSources: false,
  eslintPackages: ['eslint-v9-js'],
  files: [],
  ignores: [],
  jscpdThreshold: 2,
  jscpdFormat: [],
  jscpdIgnore: [],
  stylelint: false,
  structurelint: false,
  skillslint: false,
  justifyDisable: 'off',
}));

vi.mock('prompts', () => ({
  default: {
    prompt: vi.fn((questions: { name: string } | { name: string }[]) =>
      Promise.resolve(
        Object.fromEntries([questions].flat().map(({ name }) => [name, answers[name]]))
      )
    ),
  },
}));
vi.mock('@ladamczyk/qoq-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ladamczyk/qoq-utils')>()),
  executeCommand: vi.fn(),
}));
vi.mock('../helpers/packages.ts', () => ({ installPackages: vi.fn() }));
vi.mock('../helpers/stats.ts', () => ({
  askStatsConsent: vi.fn(() => Promise.resolve(false)),
  getUsedOptions: vi.fn(() => []),
  sendStats: vi.fn(),
  writeStatsConsent: vi.fn(),
}));
vi.mock('../helpers/skillHint.ts', () => ({
  printSkillHint: vi.fn(),
  shouldShowSkillHint: vi.fn(() => false),
  suggestSkill: vi.fn(),
}));

describe('initConfig in an empty directory', () => {
  const originalCwd = process.cwd();
  let projectDir: string;

  beforeEach(() => {
    projectDir = mkdtempSync(join(tmpdir(), 'qoq-init-'));
    process.chdir(projectDir);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.chdir(originalCwd);
    rmSync(projectDir, { recursive: true, force: true });
  });

  it('resolves without throwing', async () => {
    await expect(initConfig(undefined)).resolves.toBeDefined();
  });

  it('writes .prettierrc inside the directory', async () => {
    await initConfig(undefined);

    expect(existsSync(join(projectDir, '.prettierrc'))).toBe(true);
  });

  it('writes a qoq.config.js without a configPaths key', async () => {
    await initConfig(undefined);

    const written = readFileSync(join(projectDir, 'qoq.config.js'), 'utf-8');

    expect(written).toContain('export default');
    expect(written).not.toContain('configPaths');
  });
});
