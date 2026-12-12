#!/usr/bin/env node
// Fake `qoq` for future-flags.mjs's tests and the evals: point QOQ_BIN at this
// file. `config --json` imports the cwd's qoq.config.js, so comments and
// duplicate keys resolve as the real CLI resolves them. MOCK_QOQ picks the case:
//   old  — a CLI without the `config` command (≤ 7.8.0); `config` must never run
//   fail — `config --json` exits 1, as on a config that throws

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const scenario = process.env.MOCK_QOQ ?? '';

if (args.includes('--help')) {
  process.stdout.write(
    `qoq\n\nCommands:\n  [...tools]  Run quality checks\n${scenario === 'old' ? '' : '  config      Print qoq.config as resolved\n'}`
  );
  process.exit(0);
}
if (args[0] !== 'config' || scenario === 'old') {
  process.stderr.write('mock qoq: ran checks, which an old CLI does on `config`\n');
  process.exit(2);
}
if (scenario === 'fail') {
  process.stderr.write('SyntaxError: Unexpected token in qoq.config.js\n');
  process.exit(1);
}
const file = join(process.cwd(), 'qoq.config.js');
const config = existsSync(file) ? (await import(pathToFileURL(file).href)).default : {};
process.stdout.write(`${JSON.stringify({ filepath: existsSync(file) ? file : null, config })}\n`);
