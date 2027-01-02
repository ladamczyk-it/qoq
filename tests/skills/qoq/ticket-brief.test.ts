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

describe('ticket-brief --dispatch', () => {
  const suggested = (block: string, field: string): string =>
    block.replace('- **Agent tier:** `haiku`\n', `$&${field}\n`);

  const specTicket = (field?: string, files = ['Test: `tests/a.test.ts`']): string => {
    const block = ticket('1.1', 'todo').replace(
      '  - Modify: `src/a.ts`',
      files.map((f) => `  - ${f}`).join('\n')
    );
    return field === undefined ? block : suggested(block, field);
  };

  const single = (block: string, status = 'todo'): string =>
    plan([`| M1  | [A](m1-a.md) | ${status} | none | a |`], { 'm1-a.md': milestone([block]) });

  it.each([
    ['a Test: file and no field', specTicket()],
    [
      'the untouched placeholder',
      specTicket(
        '- **Suggested cases:** <absent until `qoq execute` asks `qoq-test-advisor`> none |\n  one line each'
      ),
    ],
    ['an empty field', specTicket('- **Suggested cases:**')],
    ['a spec under Modify:', specTicket(undefined, ['Modify: `src/a.spec.ts:12-40`'])],
    ['a pytest file', specTicket(undefined, ['Create: `tests/test_api.v2.py`'])],
    ['a spec second on its line', specTicket(undefined, ['Modify: `src/a.ts`, `src/a.test.ts`'])],
    [
      'a spec on a later line, without Test:',
      specTicket(undefined, ['Modify: `src/a.ts`', 'Modify: `src/a.spec.ts`']),
    ],
    ['an unquoted spec', specTicket(undefined, ['Modify: src/a.spec.ts'])],
    ['a file under __tests__/', specTicket(undefined, ['Modify: `src/__tests__/a.ts`'])],
    ['a Test: path with no spec name', specTicket(undefined, ['Test: `tests/a.ts`'])],
    ['a _test. file', specTicket(undefined, ['Create: `pkg/a_test.go`'])],
  ])('refuses %s, only under --dispatch', (_, block) => {
    const { stdout, stderr, status } = run(single(block), '--dispatch');
    expect(status).toBe(2);
    expect(stdout).toBe('');
    expect(stderr).toMatch(/1\.1.*qoq-test-advisor/);
    expect(run(single(block)).status).toBe(0);
  });

  it('prints the brief of a spec ticket answering none, past an unfilled done ticket', () => {
    const done = specTicket().replaceAll('1.1', '1.0').replace('todo', 'done');
    const dir = plan(['| M1  | [A](m1-a.md) | todo | none | a |'], {
      'm1-a.md': milestone([done, specTicket('- **Suggested cases:** none')]),
    });
    const { stdout, status } = run(dir, '--dispatch');
    expect(status).toBe(0);
    expect(stdout).toMatch(/^### Ticket 1\.1:/);
  });

  it('ends with both case sub-lines after the Contracts, without the fields around them', () => {
    const field =
      '- **Suggested cases:**\n  C1 (AC-1) first\n  C2 (AC-1) second\n- **Visual check:** obvious\n\n**Definition of done:**\n\n- [ ] gate';
    const { stdout } = run(single(specTicket(field)), '--dispatch');
    expect(stdout.indexOf('**Contracts:**')).toBeGreaterThan(-1);
    expect(stdout.split('**Contracts:**')[1]).toMatch(
      /\*\*Suggested cases:\*\*\n {2}C1 \(AC-1\) first\n {2}C2 \(AC-1\) second\n$/
    );
  });

  it('keeps case lines written without indentation', () => {
    const field =
      '- **Suggested cases:** C1 (AC-1) first\nC2 (AC-1) second\n- **Visual check:** obvious';
    expect(run(single(specTicket(field)), '--dispatch').stdout).toMatch(
      /C1 \(AC-1\) first\nC2 \(AC-1\) second\n$/
    );
  });

  it('prints a single inline case after the Contracts', () => {
    const field = '- **Suggested cases:** C1 (AC-1) only';
    expect(run(single(specTicket(field)), '--dispatch').stdout).toMatch(
      /\*\*Contracts:\*\*[\s\S]*\*\*Suggested cases:\*\* C1 \(AC-1\) only\n$/
    );
  });

  it.each([
    ['a source file', 'Modify: `src/a.ts`'],
    ['a fixture', 'Modify: `tests/fixtures/sample.json`'],
    ['a fixture under __tests__/', 'Modify: `src/__tests__/fixtures/a.json`'],
  ])('passes a ticket naming only %s, whatever the field holds', (_, file) => {
    for (const field of [undefined, '- **Suggested cases:** <absent until asked>']) {
      const { stdout, status } = run(single(specTicket(field, [file])), '--dispatch');
      expect(status).toBe(0);
      expect(stdout).not.toMatch(/Suggested cases/);
    }
  });

  it.each([
    ['Context', '**Context:** context of 1.1.'],
    ['Acceptance criteria', '- [ ] criterion of 1.1'],
  ])('ignores a bullet in %s that looks like a spec entry', (_, line) => {
    for (const bullet of ['- Test: manual', '- Note: `src/a.spec.ts`']) {
      const block = ticket('1.1', 'todo').replace(line, `$&\n  ${bullet}`);
      expect(run(single(block), '--dispatch').status).toBe(0);
    }
  });

  it('prints nothing meant for the orchestrator', () => {
    const { stdout } = run(single(specTicket('- **Suggested cases:** none')), '--dispatch');
    expect(stdout).not.toMatch(/#### Execution|Agent tier|Log:|^milestone |^ {2}1\.1 todo/m);
  });

  it.each([
    ['ticket', 'todo', 'done'],
    ['milestone', 'delivered 2026-12-01', 'done'],
  ])('refuses with empty stdout when no %s is runnable', (_, milestoneStatus, ticketStatus) => {
    const dir = single(ticket('1.1', ticketStatus), milestoneStatus);
    const { stdout, status } = run(dir, '--dispatch');
    expect(status).toBe(2);
    expect(stdout).toBe('');
  });

  it('refuses --union together with --dispatch', () => {
    const { stdout, status } = run(
      single(specTicket('- **Suggested cases:** none')),
      '--union',
      '--dispatch'
    );
    expect(status).toBe(2);
    expect(stdout).toBe('');
  });
});
