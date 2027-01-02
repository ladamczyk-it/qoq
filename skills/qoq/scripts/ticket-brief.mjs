#!/usr/bin/env node
// The next ticket's brief, straight from the plan files, so `execute` never
// re-reads a milestone file whose Logs grow with every transition, and never
// hand-copies what the dispatch must carry verbatim.
//
// Usage:   node ticket-brief.mjs <plan dir> [--union | --dispatch]
//   prints the next milestone, its tickets' status (no Logs), then the next
//   ticket's spec as written (Status to Acceptance criteria, never Execution)
//   and the milestone's Contracts.
//   --union  instead, every file the milestone's ticket commits touched: the
//            scope of the milestone gate's refactor. From git, not the tickets'
//            Files lists, because a developer's `files` can differ from the plan's.
//            Run from the project root.
//   --dispatch  instead, the developer's brief alone: the ticket spec, Contracts
//            and Suggested cases. Exit 2, printing nothing, when nothing is
//            runnable or a ticket naming a spec has no Suggested cases.
//
// Next milestone: index.md's first row neither delivered nor withdrawn whose
// local Depends on rows are delivered. A cross-repo `<repo>:M<N>` dependency is
// feature-status.mjs's to judge; it's listed, not judged. Next ticket: an
// `in-progress` one first (a run that died mid-flight), then the first `todo`
// whose dependencies, in any milestone, are `done` or delivered. None runnable
// with work left prints what each ticket waits on.
//
// Exit code: 0 printed, 2 a usage error or an unreadable plan.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { closed, delivered, label, list, table } from './feature-state.mjs';

const args = process.argv.slice(2);
const union = args.includes('--union');
const dispatch = args.includes('--dispatch');
const [dir] = args.filter((a) => a !== '--union' && a !== '--dispatch');

const fail = (message) => {
  process.stderr.write(`ticket-brief: ${message}\n`);
  process.exit(2);
};

if (!dir || (union && dispatch)) {
  fail('usage: ticket-brief.mjs <plan dir> [--union | --dispatch]');
}
const indexPath = join(dir, 'index.md');
if (!existsSync(indexPath)) {
  fail(`no ${indexPath}: a plan is a directory with an index.md`);
}

const rows = table(readFileSync(indexPath, 'utf8'), ['#', 'Milestone', 'Status', 'Depends on']);
const byId = new Map(rows.map((r) => [r['#'], r]));
const local = (deps) => deps.filter((d) => !d.includes(':'));
const next = rows.find(
  (r) =>
    !closed(r.Status) &&
    local(list(r['Depends on'])).every((d) => delivered(byId.get(d)?.Status ?? ''))
);

if (!next) {
  const message =
    'no runnable milestone: every row is delivered, withdrawn or waiting on one that is not';
  if (dispatch) {
    fail(message);
  }
  process.stdout.write(`${message}\n`);
  process.exit(0);
}

const fileOf = (row) => row.Milestone.match(/\]\(([^)]+)\)/)?.[1];
const file = fileOf(next);
if (!file || !existsSync(join(dir, file))) {
  fail(`milestone ${next['#']} links no file in ${dir}`);
}
const text = readFileSync(join(dir, file), 'utf8');

// Not agent-guard.mjs's isTestPath: that one counts fixtures.
const SPEC_NAME = /(\.(spec|test)\.[^/\s]+|_test\.[^/\s]+|(^|\/)test_[^/\s.]+\.[^/\s]+)$/i;
const isSpec = (path) =>
  SPEC_NAME.test(path) || (/(^|\/)__tests__\//.test(path) && !/fixtures(__)?\//.test(path));

// A `- **Name:**` field's value and its indented sub-lines; undefined without the field.
const indentedField = (markdown, name) =>
  markdown.match(
    new RegExp(`^- \\*\\*${name}:\\*\\*(.*(?:\\n(?:[ \\t]*\\n)*(?:[ \\t]+\\S|C\\d+ ).*)*)`, 'm')
  )?.[1];

// `**Files:**` and its indented sub-lines, every path on them, quoted or not.
const namesSpec = (spec) => {
  const files = indentedField(spec, 'Files') ?? '';
  return /^[ \t]+- Test:/m.test(files) || files.split(/[\s`,;()]+/).some(isSpec);
};

// `### Ticket 1.2: Title` up to the next ticket; the spec ends where Execution starts.
const parseTickets = (markdown) =>
  markdown
    .split(/^(?=### Ticket )/m)
    .slice(1)
    .map((block) => {
      const heading = block.slice(0, block.indexOf('\n')).replace(/^### Ticket /, '');
      const id = heading.slice(0, heading.indexOf(':'));
      const title = heading.slice(heading.indexOf(':') + 1).trim();
      const field = (name) =>
        block.match(new RegExp(`^- \\*\\*${name}:\\*\\*\\s*(.*)$`, 'm'))?.[1]?.trim() ?? '';
      return {
        id,
        title,
        status: field('Status'),
        dependsOn: list(field('Depends on')).map((d) => d.replace(/^Ticket\s+/i, '')),
        spec: block.split(/^#### Execution/m)[0].trimEnd(),
        suggested: indentedField(block, 'Suggested cases')?.trimEnd(),
        commit: block.match(/^\*\*Commit:\*\*.*?\b([0-9a-f]{7,40})\b/m)?.[1],
      };
    });

const tickets = parseTickets(text);

if (union) {
  const files = new Set();
  for (const { commit } of tickets.filter((t) => t.commit)) {
    const show = spawnSync('git', ['show', '--name-only', '--format=', commit], {
      encoding: 'utf8',
    });
    if (show.status !== 0) {
      fail(`git show ${commit} failed: ${show.stderr.trim()}`);
    }
    show.stdout
      .split('\n')
      .filter(Boolean)
      .forEach((f) => files.add(f));
  }
  process.stdout.write(files.size ? `${[...files].join('\n')}\n` : '');
  process.exit(0);
}

const crossRepo = list(next['Depends on']).filter((d) => d.includes(':'));
const out = [
  `milestone ${next['#']} ${label(next.Milestone)} (${next.Status}) — ${join(dir, file)}`,
  ...(crossRepo.length
    ? [`cross-repo dependencies, for feature-status.mjs: ${crossRepo.join(', ')}`]
    : []),
  ...tickets.map((t) => `  ${t.id} ${t.status} ${t.title}`),
];

// A dependency may point into any milestone: met when its ticket is `done`, or its
// milestone (`1.x` is M1's) is delivered.
const statuses = new Map(
  rows
    .map(fileOf)
    .filter((f) => f && existsSync(join(dir, f)))
    .flatMap((f) => parseTickets(readFileSync(join(dir, f), 'utf8')))
    .map((t) => [t.id, t.status])
);
const met = (d) =>
  statuses.get(d) === 'done' || delivered(byId.get(`M${d.split('.')[0]}`)?.Status ?? '');
const ticket =
  tickets.find((t) => t.status === 'in-progress') ??
  tickets.find((t) => t.status === 'todo' && t.dependsOn.every(met));

if (!ticket && dispatch) {
  fail(`no runnable ticket in milestone ${next['#']}`);
}

const filled = Boolean(ticket?.suggested?.trim()) && !ticket.suggested.includes('<absent until');

if (!ticket && tickets.every((t) => ['done', 'blocked'].includes(t.status))) {
  out.push(
    '',
    'no runnable ticket: every ticket is done or blocked, so the milestone gate is next'
  );
} else if (!ticket) {
  out.push('', 'no runnable ticket, and the milestone is not ready for its gate:');
  for (const t of tickets.filter((t) => !['done', 'blocked'].includes(t.status))) {
    const waits = t.dependsOn
      .filter((d) => !met(d))
      .map((d) => `${d} (${statuses.get(d) ?? 'no such ticket'})`);
    out.push(
      waits.length ? `  ${t.id} waits on ${waits.join(', ')}` : `  ${t.id} has status ${t.status}`
    );
  }
} else if (dispatch && !filled && namesSpec(ticket.spec)) {
  fail(`ticket ${ticket.id} names a spec but has no Suggested cases: ask qoq-test-advisor`);
} else {
  const contracts = text.match(
    /^\*\*Contracts:\*\*([\s\S]*?)(?=^\*\*(Visual sign-off|Scenarios|External):\*\*|^## )/m
  );
  const brief = [ticket.spec, '', `**Contracts:**${(contracts?.[1] ?? ' none').trimEnd()}`];
  if (dispatch) {
    if (filled) {
      brief.push('', `**Suggested cases:**${ticket.suggested}`);
    }
    process.stdout.write(`${brief.join('\n')}\n`);
    process.exit(0);
  }
  out.push('', `next: ticket ${ticket.id}`, '', ...brief);
}
process.stdout.write(`${out.join('\n')}\n`);
