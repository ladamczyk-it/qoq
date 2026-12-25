#!/usr/bin/env node
// What ESLint actually enforces, before and after `qoq init` replaces the
// project's config: setup overwrites the old file, so the "before" half is
// captured first or never.
//
// Usage:   node eslint-rules.mjs capture <out.json> <file>...
//          node eslint-rules.mjs diff <before.json> <after.json>
//   run from the project root, with one sample file per kind (source, test, …).
//   `capture` resolves each with the project's own ESLint and config.
//
// Exit code: 0, or 2 when nothing could be resolved.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

const fail = (message) => {
  process.stderr.write(`qoq eslint-rules: ${message}\n`);
  process.exit(2);
};

const [mode, first, ...rest] = process.argv.slice(2);

if (mode === 'capture' && first && rest.length) {
  let eslint;
  try {
    const require = createRequire(join(process.cwd(), 'package.json'));
    const { ESLint } = await import(pathToFileURL(require.resolve('eslint')).href);
    eslint = new ESLint();
  } catch (error) {
    fail(`can't load the project's ESLint: ${error.message}`);
  }

  const out = {};
  for (const file of rest) {
    try {
      out[file] = (await eslint.calculateConfigForFile(file))?.rules ?? {};
    } catch (error) {
      fail(`can't resolve the config for ${file}: ${error.message}`);
    }
  }

  mkdirSync(dirname(first), { recursive: true });
  writeFileSync(first, JSON.stringify(out));
  process.exit(0);
}

if (mode !== 'diff' || !first || rest.length !== 1) {
  fail('usage: eslint-rules.mjs <capture <out.json> <file>... | diff <before> <after>>');
}

const SEVERITY = { off: 0, warn: 1, error: 2 };
const parse = (entry) => {
  const [severity, ...options] = [entry ?? 0].flat();
  return { severity: SEVERITY[severity] ?? severity, options };
};

const before = JSON.parse(readFileSync(first, 'utf8'));
const after = JSON.parse(readFileSync(rest[0], 'utf8'));

for (const [file, rules] of Object.entries(before)) {
  const groups = { 'newly enabled': [], loosened: [], 'options changed': [] };
  const next = after[file] ?? {};

  for (const rule of new Set([...Object.keys(rules), ...Object.keys(next)])) {
    const old = parse(rules[rule]);
    const now = parse(next[rule]);

    if (old.severity === 0 && now.severity > 0) {
      groups['newly enabled'].push(rule);
    } else if (now.severity < old.severity) {
      groups.loosened.push(rule);
    } else if (now.severity > 0 && !isDeepStrictEqual(old.options, now.options)) {
      groups['options changed'].push(rule);
    }
  }

  process.stdout.write(`## ${file}\n`);
  for (const [name, list] of Object.entries(groups)) {
    process.stdout.write(`${name} (${list.length}): ${list.sort().join(', ')}\n`);
  }
}
