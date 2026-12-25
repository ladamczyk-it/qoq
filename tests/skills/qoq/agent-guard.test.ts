// `check()` is the policy; the subprocess cases pin the hook contract Claude
// Code reads: exit 2 with a reason on stderr blocks, exit 0 allows.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { check } from '../../../skills/qoq/scripts/agent-guard.mjs';

const PROJECT = '/work/app';
const SCRIPTS = fileURLToPath(new URL('../../../skills/qoq/scripts/', import.meta.url));
const SCRIPT = join(SCRIPTS, 'agent-guard.mjs');

const bash = (role: string, command: string): string | null =>
  check(role, { tool_name: 'Bash', tool_input: { command } }, PROJECT);
const write = (role: string, file_path: string, tool_name = 'Write'): string | null =>
  check(role, { tool_name, tool_input: { file_path } }, PROJECT);

const allows = (role: string, command: string): void => {
  expect(bash(role, command), `${role} should run: ${command}`).toBeNull();
};
const blocks = (role: string, command: string): void => {
  expect(bash(role, command), `${role} should not run: ${command}`).not.toBeNull();
};

const hook = (role: string, command: string) =>
  spawnSync(process.execPath, [SCRIPT], {
    input: JSON.stringify({
      agent_type: `qoq:${role}`,
      tool_name: 'Bash',
      tool_input: { command },
    }),
    encoding: 'utf8',
  });

describe('agent-guard', () => {
  it('node runs only scripts outside the code under test, never inline code', () => {
    expect(bash('qoq-tester', `node ${SCRIPTS}summarize.mjs .qoq/reports`)).toBeNull();
    expect(bash('qoq-tester', 'node /work/app/tests/scripts/x.mjs')).not.toBeNull();
    // Through a symlink, the way a checkout keeps the skill at .claude/skills/qoq.
    const link = join(mkdtempSync(join(tmpdir(), 'agent-guard-')), 'scripts');
    symlinkSync(SCRIPTS, link);
    expect(bash('qoq-tester', `node ${link}/summarize.mjs r`)).toBeNull();
    expect(bash('qoq-tester', 'npm test 2>&1 > /dev/null')).toBeNull();

    expect(
      bash('qoq-tester', "node -e \"require('fs').writeFileSync('src/a.ts', '')\"")
    ).not.toBeNull();
    expect(bash('qoq-tester', 'rm -rf src')).not.toBeNull();
    expect(bash('qoq-tester', "sed -i 's/a/b/' src/index.ts")).not.toBeNull();
    expect(bash('qoq-tester', 'echo x > src/index.ts')).not.toBeNull();
    expect(bash('qoq-tester', 'git checkout -- src')).not.toBeNull();
  });

  it('cd reaches the project from a subdirectory, and goes nowhere else', () => {
    allows('qoq-tester', 'cd /work/app && npx qoq staged src/a.ts');
    allows('qoq-tester', 'cd /work/app/packages/x && npm test');
    for (const command of ['cd', 'cd ..', 'cd -', 'cd packages', 'cd /tmp', 'cd /work/apple']) {
      blocks('qoq-tester', command);
    }
    expect(bash('qoq-tester', 'cd ..')).toMatch(/absolute path inside the project \(\/work\/app\)/);
  });

  it('an inline variable prefix is refused, even before an allowed command', () => {
    blocks('qoq-tester', 'NODE_OPTIONS=--require=/tmp/x.js npm test');
    blocks('qoq-tester', 'cd /work/app && FORCE_COLOR=0 npm test');
    expect(bash('qoq-tester', 'CI=1 npm test')).toMatch(/inline variable/);
  });

  it('a clever compound still has every segment checked', () => {
    expect(bash('qoq-sheriff', 'git diff main...HEAD; rm -rf src')).not.toBeNull();
    expect(bash('qoq-sheriff', 'git log | tee notes.txt')).not.toBeNull();
    expect(bash('qoq-sheriff', 'echo $(touch pwned)')).not.toBeNull();
    expect(bash('qoq-sheriff', 'find . -name "*.ts" -delete')).not.toBeNull();
    expect(bash('qoq-reviewer', 'git diff >> review.md')).not.toBeNull();
    expect(bash('qoq-sheriff', 'echo x>src/a.ts')).not.toBeNull();
    expect(bash('qoq-sheriff', 'git diff 1>out.txt')).not.toBeNull();
    expect(bash('qoq-sheriff', 'grep -n "a>b" src/a.ts')).toBeNull();
  });

  it.each(['qoq-sheriff', 'qoq-reviewer'] as const)(
    '%s reads git history and nothing else',
    (role) => {
      expect(bash(role, 'git diff --stat main...HEAD')).toBeNull();
      expect(bash(role, 'git -C /tmp/pr-clone show HEAD:src/auth.ts')).toBeNull();
      expect(bash(role, 'git log --oneline -20 && git merge-base main HEAD')).toBeNull();
      expect(bash(role, 'grep -rn "eval(" src | head -20')).toBeNull();

      expect(bash(role, 'git commit -am fix')).not.toBeNull();
      expect(bash(role, 'git apply fix.patch')).not.toBeNull();
      expect(bash(role, 'npm test')).not.toBeNull();
      expect(bash(role, "node -e \"require('fs').writeFileSync('x', '')\"")).not.toBeNull();
    }
  );

  it('qoq-bumper clones only outside the project', () => {
    expect(
      bash('qoq-bumper', 'git clone --depth 1 https://github.com/eslint/eslint /tmp/scratch/eslint')
    ).toBeNull();
    expect(bash('qoq-bumper', 'git -C /tmp/scratch/eslint fetch --tags')).toBeNull();
    expect(bash('qoq-bumper', 'npm view eslint versions --json')).toBeNull();

    expect(
      bash('qoq-bumper', 'git clone --depth 1 https://github.com/eslint/eslint')
    ).not.toBeNull();
    expect(
      bash('qoq-bumper', 'git clone https://github.com/eslint/eslint /work/app/vendor/eslint')
    ).not.toBeNull();
    expect(
      bash('qoq-bumper', 'git clone https://github.com/eslint/eslint vendor/eslint')
    ).not.toBeNull();
    expect(bash('qoq-bumper', 'npm install eslint@9')).not.toBeNull();
  });

  it('qoq-tester writes test files and leaves the code under test alone', () => {
    expect(write('qoq-tester', '/work/app/src/auth/TokenService.spec.ts')).toBeNull();
    expect(write('qoq-tester', '/work/app/src/auth/token.test.tsx', 'Edit')).toBeNull();
    expect(write('qoq-tester', '/work/app/src/auth/__tests__/helpers.ts')).toBeNull();
    expect(write('qoq-tester', '/work/app/test/fixtures/user.json')).toBeNull();

    expect(write('qoq-tester', '/work/app/src/auth/TokenService.ts')).not.toBeNull();
    expect(write('qoq-tester', '/work/app/src/auth/TokenService.ts', 'Edit')).not.toBeNull();
    expect(write('qoq-tester', '/work/app/package.json', 'MultiEdit')).not.toBeNull();

    allows('qoq-tester', 'npm test -- src/auth/TokenService.spec.ts');
    allows('qoq-tester', 'npm run test:execute -- src/auth/TokenService.spec.ts');
    allows('qoq-tester', 'npx qoq staged src/auth/TokenService.spec.ts');
    blocks('qoq-tester', 'npx qoq --fix');
    blocks('qoq-tester', "sed -i 's/throw/return/' src/auth/TokenService.ts");
  });

  it('a reporter has no Write or Edit to fall back on', () => {
    expect(write('qoq-sheriff', '/work/app/src/a.spec.ts')).not.toBeNull();
  });

  it('an unknown role is refused rather than waved through', () => {
    expect(bash('qoq-nobody', 'ls')).not.toBeNull();
  });

  it('run through a symlinked skill directory, the hook still blocks', () => {
    const link = join(mkdtempSync(join(tmpdir(), 'agent-guard-')), 'scripts');
    symlinkSync(SCRIPTS, link);
    const { status } = spawnSync(process.execPath, [`${link}/agent-guard.mjs`], {
      input: JSON.stringify({
        agent_type: 'qoq:qoq-tester',
        tool_name: 'Write',
        tool_input: { file_path: '/work/app/src/a.ts' },
      }),
    });
    expect(status).toBe(2);
  });

  it('as a hook: exit 2 and a reason on stderr blocks; exit 0 allows', () => {
    const ok = hook('qoq-sheriff', 'git diff');
    expect(ok.status).toBe(0);
    expect(ok.stderr).toBe('');

    const no = hook('qoq-sheriff', 'rm -rf src');
    expect(no.status).toBe(2);
    expect(no.stderr).toMatch(/^qoq-sheriff: `rm` is not allowed\. You may run .*`git diff\|log/);
    expect(no.stderr).toMatch(/Hand back to your caller/);

    expect(
      spawnSync(process.execPath, [SCRIPT], {
        input: 'not json',
        encoding: 'utf8',
      }).status
    ).toBe(2);
  });

  it('as a hook: lets every agent without a role through, the main thread included', () => {
    for (const agent of ['qoq:qoq-developer', 'general-purpose', 'other:qoq-x', undefined]) {
      const { status } = spawnSync(process.execPath, [SCRIPT], {
        input: JSON.stringify({
          agent_type: agent,
          tool_name: 'Bash',
          tool_input: { command: 'rm -rf src' },
        }),
      });
      expect(status).toBe(0);
    }
  });
});

describe('agent-guard qoq-pr-manager', () => {
  it('pushes and opens pull requests, never rewriting, deleting or merging', () => {
    expect(bash('qoq-pr-manager', 'git push --no-verify -u origin plan/x-1 plan/x')).toBeNull();
    allows('qoq-pr-manager', 'gh pr create --base main --head plan/x --title t --body-file /tmp/b');
    allows('qoq-pr-manager', 'gh stack link --open plan/x-1 plan/x');
    for (const command of [
      'git push --force origin plan/x',
      'git push --force-with-lease origin plan/x',
      'git push -uf origin plan/x',
      'git push origin +plan/x',
      'git push origin :plan/x',
      'git push --delete origin plan/x',
      'gh pr merge 1',
      'gh stack merge 1',
      'gh stack push',
      'git switch -C plan/x main',
      'git rebase main',
      'git commit -m x',
    ]) {
      blocks('qoq-pr-manager', command);
    }
  });

  it('writes PR bodies to the temp dir only', () => {
    expect(write('qoq-pr-manager', join(tmpdir(), 'body.md'))).toBeNull();
    expect(write('qoq-pr-manager', '/work/app/body.md')).not.toBeNull();
    expect(write('qoq-pr-manager', join(tmpdir(), '../work/app/a.ts'))).not.toBeNull();
  });
});
