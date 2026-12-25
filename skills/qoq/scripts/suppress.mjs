#!/usr/bin/env node
// The counting and the source edit of `qoq init`'s suppression offer. Both are
// mechanical over many files, so they aren't left to a model to repeat by hand.
//
// Usage:   node suppress.mjs <report-dir> count
//          node suppress.mjs <report-dir> apply --reason <text> <lint|stylelint>:<rule>...
//   run from the project root. `count` lists each rule with how many files and
//   findings it has. `apply` puts a file-level disable, under a `@todo <reason>`
//   comment, at the top of every file that reports one of the named rules.
//
// Exit code: 0, or 2 on bad usage or a missing report.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const fail = (message) => {
  process.stderr.write(`qoq suppress: ${message}\n`);
  process.exit(2);
};

const argv = process.argv.slice(2);
const reasonAt = argv.indexOf('--reason');
const reason = reasonAt === -1 ? undefined : argv[reasonAt + 1];
const [reportDir, mode, ...wanted] = argv.filter(
  (_, index) => reasonAt === -1 || (index !== reasonAt && index !== reasonAt + 1)
);

if (!reportDir || !['count', 'apply'].includes(mode)) {
  fail('usage: suppress.mjs <report-dir> <count|apply --reason <text> <tool>:<rule>...>');
}

const read = (name) => {
  const path = join(reportDir, `${name}-report.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
};

const lint = read('lint');
const stylelint = read('stylelint');

if (!lint && !stylelint) {
  fail(`no lint or stylelint report in ${reportDir}: run the gate first`);
}

// A parse error has no rule, so no disable comment can silence it.
const findings = [
  ...(lint ?? []).flatMap(({ filePath, messages }) =>
    messages.map(({ ruleId }) => ({ tool: 'lint', rule: ruleId, file: filePath }))
  ),
  ...(stylelint ?? []).flatMap(({ source, warnings }) =>
    warnings.map(({ rule }) => ({ tool: 'stylelint', rule, file: source }))
  ),
].filter(({ rule, file }) => rule && file);

if (mode === 'count') {
  const rules = new Map();

  for (const { tool, rule, file } of findings) {
    const entry = rules.get(`${tool}:${rule}`) ?? { files: new Set(), findings: 0 };
    entry.files.add(file);
    entry.findings++;
    rules.set(`${tool}:${rule}`, entry);
  }

  for (const [name, entry] of [...rules].sort((a, b) => b[1].files.size - a[1].files.size)) {
    process.stdout.write(`${name}  ${entry.files.size} file(s), ${entry.findings} finding(s)\n`);
  }
  process.exit(0);
}

if (!reason || /[\r\n]|\*\//.test(reason) || wanted.length === 0) {
  fail('apply needs --reason <one line, no "*/"> and at least one <tool>:<rule>');
}

const byFile = new Map();

for (const { tool, rule, file } of findings) {
  if (wanted.includes(`${tool}:${rule}`)) {
    const path = resolve(file);
    const entry = byFile.get(path) ?? { tool, rules: new Set() };
    entry.rules.add(rule);
    byFile.set(path, entry);
  }
}

for (const [path, { tool, rules }] of byFile) {
  const names = [...rules].sort().join(', ');
  // Assembled, so justify-disable doesn't read this file's own text as a directive.
  const directive = `${tool === 'stylelint' ? 'stylelint' : 'eslint'}-disable`;
  const header =
    tool === 'stylelint'
      ? `/* @todo ${reason} */\n/* ${directive} ${names} */\n`
      : `// @todo ${reason}\n/* ${directive} ${names} */\n`;
  const source = readFileSync(path, 'utf8');
  // A shebang has to stay on the first line.
  const shebang = /^#!.*\n/.exec(source)?.[0] ?? '';

  writeFileSync(path, `${shebang}${header}${source.slice(shebang.length)}`);
  process.stdout.write(`${relative(process.cwd(), path)}: ${names}\n`);
}
