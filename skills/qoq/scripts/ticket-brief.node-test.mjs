// node --test skills/qoq/scripts/ticket-brief.node-test.mjs
//
// The brief has to be the plan's own text: `execute` pastes it into a dispatch
// as is, and a dropped criterion is a ticket narrowed without anyone deciding to.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const SCRIPT = new URL('ticket-brief.mjs', import.meta.url).pathname;

const ticket = (id, status, deps = 'none', files = ['src/a.ts']) => `### Ticket ${id}: Title ${id}

- **Status:** ${status}
- **Size:** S
- **Depends on:** ${deps}
- **Files:**
${files.map((f) => `  - Modify: \`${f}\``).join('\n')}

**Context:** context of ${id}.

**Acceptance criteria:**

- [ ] criterion of ${id}

#### Execution

- **Agent tier:** \`haiku\`

- **Log:**
  - \`2026-12-01 10:00\` dispatched @ haiku (attempt 1) for ${id}
`;

const plan = (milestones, files) => {
  const dir = mkdtempSync(join(tmpdir(), 'brief-'));
  writeFileSync(
    join(dir, 'index.md'),
    `# P\n\n**Plan status:** in-progress\n\n## Milestones\n\n| #   | Milestone | Status | Depends on | Summary |\n| --- | --- | --- | --- | --- |\n${milestones.join('\n')}\n`
  );
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(dir, name), body);
  }
  return dir;
};

const milestone = (tickets) =>
  `# Milestone 2: B\n\n## Scope\n\n**Contracts:**\n\n\`\`\`ts\nexport type T = 1;\n\`\`\`\n\n**Scenarios:**\n\n- **Given** x\n\n## Tickets\n\n${tickets.join('\n')}`;

const run = (dir, ...flags) =>
  spawnSync(process.execPath, [SCRIPT, dir, ...flags], { encoding: 'utf8' });

const twoMilestones = (tickets) =>
  plan(
    [
      '| M1  | [A](m1-a.md) | delivered 2026-12-01 | none | a |',
      '| M2  | [B](m2-b.md) | in-progress | M1 | b |',
    ],
    { 'm1-a.md': milestone([ticket('1.1', 'done')]), 'm2-b.md': milestone(tickets) }
  );

test('the next ticket is the first todo whose dependencies are done, with its spec verbatim and the Contracts', () => {
  const dir = twoMilestones([
    ticket('2.1', 'done'),
    ticket('2.2', 'todo', 'Ticket 2.3'),
    ticket('2.3', 'todo', 'Ticket 2.1'),
  ]);
  const { stdout, status } = run(dir);
  assert.equal(status, 0);
  assert.match(stdout, /^milestone M2 B \(in-progress\)/m);
  assert.match(stdout, /^next: ticket 2\.3$/m);
  assert.match(stdout, /^\*\*Context:\*\* context of 2\.3\.$/m);
  assert.match(stdout, /^- \[ \] criterion of 2\.3$/m);
  assert.match(stdout, /export type T = 1;/);
  assert.doesNotMatch(
    stdout,
    /Execution|dispatched @|Agent tier|Scenarios/,
    'the orchestrator-only parts never reach a brief'
  );
});

test('an in-progress ticket comes first: a run died mid-flight', () => {
  const dir = twoMilestones([ticket('2.1', 'todo'), ticket('2.2', 'in-progress')]);
  assert.match(run(dir).stdout, /^next: ticket 2\.2$/m);
});

test('every ticket done or blocked points at the milestone gate', () => {
  const dir = twoMilestones([ticket('2.1', 'done'), ticket('2.2', 'blocked')]);
  assert.match(run(dir).stdout, /milestone gate is next/);
});

test('--union lists every file the ticket commits touched, once, from git', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brief-'));
  const git = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' }).stdout.trim();
  git('init', '-q');
  git('config', 'user.email', 't@t');
  git('config', 'user.name', 't');
  const commit = (files) => {
    files.forEach((f) => writeFileSync(join(dir, f), f + Math.random()));
    git('add', '.');
    git('commit', '-qm', 'x');
    return git('rev-parse', '--short', 'HEAD');
  };
  const a = commit(['a.ts', 'a.spec.ts']);
  const b = commit(['a.ts', 'b.ts']);
  const withCommit = (id, hash) => ticket(id, 'done').replace(/$/, `\n**Commit:** \`${hash}\`\n`);
  const planDir = twoMilestones([
    withCommit('2.1', a),
    withCommit('2.2', b),
    ticket('2.3', 'blocked'),
  ]);
  const { stdout } = spawnSync(process.execPath, [SCRIPT, planDir, '--union'], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.deepEqual(stdout.trim().split('\n').sort(), ['a.spec.ts', 'a.ts', 'b.ts']);
});

test('a milestone waiting on an undelivered one is not next', () => {
  const dir = plan(
    ['| M1  | [A](m1-a.md) | blocked | none | a |', '| M2  | [B](m2-b.md) | todo | M1 | b |'],
    {
      'm1-a.md': milestone([ticket('1.1', 'blocked')]),
      'm2-b.md': milestone([ticket('2.1', 'todo')]),
    }
  );
  assert.match(run(dir).stdout, /^milestone M1 A/m);
});

test('a directory without index.md is a usage error', () => {
  assert.equal(run(mkdtempSync(join(tmpdir(), 'brief-'))).status, 2);
});
