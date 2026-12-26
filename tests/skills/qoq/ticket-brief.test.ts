// The brief has to be the plan's own text: `execute` pastes it into a dispatch
// as is, and a dropped criterion is a ticket narrowed without anyone deciding to.

import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(
  new URL('../../../skills/qoq/scripts/ticket-brief.mjs', import.meta.url)
);

const ticket = (
  id: string,
  status: string,
  deps = 'none',
  files = ['src/a.ts']
): string => `### Ticket ${id}: Title ${id}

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

const plan = (milestones: string[], files: Record<string, string>): string => {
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

const milestone = (tickets: string[]): string =>
  `# Milestone 2: B\n\n## Scope\n\n**Contracts:**\n\n\`\`\`ts\nexport type T = 1;\n\`\`\`\n\n**Scenarios:**\n\n- **Given** x\n\n## Tickets\n\n${tickets.join('\n')}`;

const run = (dir: string, ...flags: string[]): SpawnSyncReturns<string> =>
  spawnSync(process.execPath, [SCRIPT, dir, ...flags], { encoding: 'utf8' });

const twoMilestones = (tickets: string[]): string =>
  plan(
    [
      '| M1  | [A](m1-a.md) | delivered 2026-12-01 | none | a |',
      '| M2  | [B](m2-b.md) | in-progress | M1 | b |',
    ],
    { 'm1-a.md': milestone([ticket('1.1', 'done')]), 'm2-b.md': milestone(tickets) }
  );

describe('ticket-brief', () => {
  it('picks the first todo whose dependencies are done, with its spec verbatim and the Contracts', () => {
    const dir = twoMilestones([
      ticket('2.1', 'done'),
      ticket('2.2', 'todo', 'Ticket 2.3'),
      ticket('2.3', 'todo', 'Ticket 2.1'),
    ]);
    const { stdout, status } = run(dir);
    expect(status).toBe(0);
    expect(stdout).toMatch(/^milestone M2 B \(in-progress\)/m);
    expect(stdout).toMatch(/^next: ticket 2\.3$/m);
    expect(stdout).toMatch(/^\*\*Context:\*\* context of 2\.3\.$/m);
    expect(stdout).toMatch(/^- \[ \] criterion of 2\.3$/m);
    expect(stdout).toMatch(/export type T = 1;/);
    // The orchestrator-only parts never reach a brief.
    expect(stdout).not.toMatch(/Execution|dispatched @|Agent tier|Scenarios/);
  });

  it('picks an in-progress ticket first when a run died mid-flight', () => {
    const dir = twoMilestones([ticket('2.1', 'todo'), ticket('2.2', 'in-progress')]);
    expect(run(dir).stdout).toMatch(/^next: ticket 2\.2$/m);
  });

  it('points at the milestone gate when every ticket is done or blocked', () => {
    const dir = twoMilestones([ticket('2.1', 'done'), ticket('2.2', 'blocked')]);
    expect(run(dir).stdout).toMatch(/milestone gate is next/);
  });

  it('counts a dependency on a ticket of a delivered earlier milestone as met', () => {
    const dir = twoMilestones([ticket('2.1', 'todo', 'Ticket 1.1')]);
    expect(run(dir).stdout).toMatch(/^next: ticket 2\.1$/m);
  });

  it('counts a done ticket of a milestone not yet delivered as met', () => {
    const dir = plan(
      ['| M1  | [A](m1-a.md) | blocked | none | a |', '| M2  | [B](m2-b.md) | todo | none | b |'],
      {
        'm1-a.md': milestone([ticket('1.1', 'done'), ticket('1.2', 'todo', 'Ticket 2.1')]),
        'm2-b.md': milestone([ticket('2.1', 'todo', 'Ticket 1.1')]),
      }
    );
    expect(run(dir).stdout).toMatch(/waits on 2\.1 \(todo\)/);
  });

  it('says what each todo ticket waits on, never that the gate is next', () => {
    const dir = twoMilestones([
      ticket('2.1', 'blocked'),
      ticket('2.2', 'todo', 'Ticket 2.1'),
      ticket('2.3', 'todo', 'Ticket 2.2, Ticket 9.9'),
    ]);
    const { stdout } = run(dir);
    expect(stdout).toMatch(/^ {2}2\.2 waits on 2\.1 \(blocked\)$/m);
    expect(stdout).toMatch(/^ {2}2\.3 waits on 2\.2 \(todo\), 9\.9 \(no such ticket\)$/m);
    expect(stdout).not.toMatch(/milestone gate is next/);
  });

  it('lists every file the ticket commits touched, once, from git with --union', () => {
    const dir = mkdtempSync(join(tmpdir(), 'brief-'));
    const git = (...a: string[]): string =>
      spawnSync('git', a, { cwd: dir, encoding: 'utf8' }).stdout.trim();
    git('init', '-q');
    git('config', 'user.email', 't@t');
    git('config', 'user.name', 't');
    const commit = (files: string[]): string => {
      files.forEach((f) => writeFileSync(join(dir, f), `${f}${Math.random()}`));
      git('add', '.');
      git('commit', '-qm', 'x');
      return git('rev-parse', '--short', 'HEAD');
    };
    const a = commit(['a.ts', 'a.spec.ts']);
    const b = commit(['a.ts', 'b.ts']);
    const withCommit = (id: string, hash: string): string =>
      ticket(id, 'done').replace(/$/, `\n**Commit:** \`${hash}\`\n`);
    const planDir = twoMilestones([
      withCommit('2.1', a),
      withCommit('2.2', b),
      ticket('2.3', 'blocked'),
    ]);
    const { stdout } = spawnSync(process.execPath, [SCRIPT, planDir, '--union'], {
      cwd: dir,
      encoding: 'utf8',
    });
    expect(stdout.trim().split('\n').sort()).toStrictEqual(['a.spec.ts', 'a.ts', 'b.ts']);
  });

  it('does not treat a milestone waiting on an undelivered one as next', () => {
    const dir = plan(
      ['| M1  | [A](m1-a.md) | blocked | none | a |', '| M2  | [B](m2-b.md) | todo | M1 | b |'],
      {
        'm1-a.md': milestone([ticket('1.1', 'blocked')]),
        'm2-b.md': milestone([ticket('2.1', 'todo')]),
      }
    );
    expect(run(dir).stdout).toMatch(/^milestone M1 A/m);
  });

  it('treats a directory without index.md as a usage error', () => {
    expect(run(mkdtempSync(join(tmpdir(), 'brief-'))).status).toBe(2);
  });
});
