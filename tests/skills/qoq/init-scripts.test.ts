import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { check } from '../../../skills/qoq/scripts/agent-guard.mjs';

// Assembled, so justify-disable doesn't read the expectations as directives.
const disable = (linter: string, rules: string): string => `/* ${linter}-disable ${rules} */`;

const script = (name: string): string =>
  fileURLToPath(new URL(`../../../skills/qoq/scripts/${name}`, import.meta.url));

describe('qoq init scripts', () => {
  let dir: string;

  const run = (name: string, ...args: string[]): string =>
    execFileSync(process.execPath, [script(name), ...args], { cwd: dir, encoding: 'utf8' });
  const write = (file: string, content: unknown): void =>
    writeFileSync(join(dir, file), typeof content === 'string' ? content : JSON.stringify(content));
  const read = (file: string): string => readFileSync(join(dir, file), 'utf8');

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'qoq-suppress-'));
    write('a.js', '#!/usr/bin/env node\nvar a;\n');
    write('b.js', 'var b;\n');
    write('c.css', 'a {}\n');
    write('lint-report.json', [
      { filePath: 'a.js', messages: [{ ruleId: 'no-var' }, { ruleId: 'no-var' }] },
      { filePath: 'b.js', messages: [{ ruleId: 'no-var' }, { ruleId: 'eqeqeq' }] },
    ]);
    write('stylelint-report.json', [{ source: 'c.css', warnings: [{ rule: 'block-no-empty' }] }]);
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('counts files and findings per rule', () => {
    expect(run('suppress.mjs', '.', 'count')).toContain('lint:no-var  2 file(s), 3 finding(s)');
  });

  it('disables only the named rules, under a @todo and below a shebang', () => {
    run('suppress.mjs', '.', 'apply', '--reason', 'old code', 'lint:no-var');
    run('suppress.mjs', '.', 'apply', '--reason', 'old css', 'stylelint:block-no-empty');

    expect(read('a.js')).toBe(
      `#!/usr/bin/env node\n// @todo old code\n${disable('eslint', 'no-var')}\nvar a;\n`
    );
    expect(read('b.js')).not.toContain('eqeqeq');
    expect(read('c.css')).toBe(
      '/* @todo old css */\n/* stylelint-disable block-no-empty */\na {}\n'
    );
  });

  it('refuses a reason that would end the comment', () => {
    expect(() => run('suppress.mjs', '.', 'apply', '--reason', 'a */ b', 'lint:no-var')).toThrow(
      /Command failed/
    );
    expect(read('b.js')).toBe('var b;\n');
  });

  it('lists what a new ESLint config enables and loosens', () => {
    write('before.json', { 'a.js': { 'no-var': [2], eqeqeq: [2, 'smart'] } });
    write('after.json', { 'a.js': { 'no-var': 'off', eqeqeq: [2, 'always'], curly: 1 } });

    const output = run('eslint-rules.mjs', 'diff', 'before.json', 'after.json');

    expect(output).toContain('newly enabled (1): curly');
    expect(output).toContain('loosened (1): no-var');
    expect(output).toContain('options changed (1): eqeqeq');
  });

  it.each([
    ['qoq.config.js', true],
    ['.prettierrc', true],
    ['.eslintrc.json', true],
    ['package.json', true],
    ['src/index.ts', false],
    ['../qoq.config.js', false],
  ])('lets qoq-migrator write %s: %s', (file, allowed) => {
    const verdict = check(
      'qoq-migrator',
      { tool_name: 'Edit', tool_input: { file_path: join(dir, file) } },
      dir
    );

    expect(verdict === null).toBe(allowed);
  });
});
