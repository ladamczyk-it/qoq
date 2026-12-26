#!/usr/bin/env node
// Which stderr entries a run added, against a baseline: test-conventions.md's
// "new is what blocks" rule as a script, so no agent reads two reports and diffs
// them in its head.
//
// An entry is new when the first line of its `message` isn't in the baseline,
// ignoring absolute paths, hex ids and numbers as the digest does, or when its `files` names a file the matching baseline entry doesn't. A higher
// `count` alone isn't new: more tests legitimately print more.
//
// Usage:   node stderr-new.mjs <baseline.json> <report.json> [--accepted]
//   <baseline.json>  a copy of an earlier vitest- or jest-stderr-digest report;
//                    missing means empty, the case of a ticket with no specs yet
//   --accepted       also list the baseline entries the report still has, for a
//                    milestone's Gate evidence
//
// Output: one line per new entry, `NEW <first message line> — <files>`, with the
// full message indented under it when it has more lines.
// Exit code: 0 nothing new, 3 new entries, 2 a usage or parse error. 3, like
// check.mjs, because 1 is what node exits with when it can't start the script.

import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const accepted = args.includes('--accepted');
const [baselinePath, reportPath] = args.filter((a) => a !== '--accepted');

if (!baselinePath || !reportPath) {
  process.stderr.write('usage: stderr-new.mjs <baseline.json> <report.json> [--accepted]\n');
  process.exit(2);
}

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};

const entriesOf = (path, optional) => {
  if (!existsSync(path)) {
    return optional
      ? []
      : fail(`no report at ${path}: did the run use the stderr digest reporter?`);
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8')).entries ?? [];
  } catch (err) {
    return fail(`could not parse ${path}: ${err.message}`);
  }
};

const firstLine = (entry) => String(entry.message ?? '').split('\n')[0];
// The digest reporters' own grouping (`normalize` in vitest- and jest-stderr-digest).
const keyOf = (entry) =>
  firstLine(entry)
    .replaceAll(/(?:\/[\w.@-]+){2,}/g, '<path>')
    .replaceAll(/0x[\da-f]+|\d+/gi, '#');
const baseline = new Map();
for (const entry of entriesOf(baselinePath, true)) {
  const key = keyOf(entry);
  baseline.set(key, new Set([...(baseline.get(key) ?? []), ...(entry.files ?? [])]));
}
const report = entriesOf(reportPath, false);

const fresh = [];
const kept = [];
for (const entry of report) {
  const known = baseline.get(keyOf(entry));
  const newFiles = (entry.files ?? []).filter((f) => !known?.has(f));
  (known && !newFiles.length ? kept : fresh).push({
    entry,
    files: known ? newFiles : (entry.files ?? []),
  });
}

const lines = [];
for (const { entry, files } of fresh) {
  lines.push(`NEW ${firstLine(entry)} — ${files.join(', ') || '(no file)'}`);
  const rest = String(entry.message ?? '')
    .split('\n')
    .slice(1);
  rest.forEach((l) => lines.push(`    ${l}`));
}
if (accepted) {
  kept.forEach(({ entry }) =>
    lines.push(`ACCEPTED ${firstLine(entry)} — ${(entry.files ?? []).join(', ')}`)
  );
}
lines.push(`${fresh.length} new, ${kept.length} in baseline`);
process.stdout.write(`${lines.join('\n')}\n`);
process.exit(fresh.length ? 3 : 0);
