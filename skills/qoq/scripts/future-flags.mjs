#!/usr/bin/env node
// The project's `future.unstable_skill_*` switches, read from the config as the
// CLI resolves it (`qoq config --json`), never grepped: a commented-out,
// duplicated or computed key reads exactly as every `qoq --check` run reads it.
//
// The bin: $QOQ_BIN (tests, evals), else the nearest node_modules/.bin/qoq from
// the project up. No npx. A CLI without `config` (≤ 7.8.0) or none at all reads
// every switch as off, with one notice; there is no grep fallback, since that
// would bring the false positive back.
//
// Usage: node future-flags.mjs --project <dir> <key>...
// Prints `<key>: on|off` per key (`unstable_skill_agy_transport` prints its
// value), then at most one `notice: …` line. Always exits 0.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NOTICE =
  'future flags off: qoq CLI lacks `config --json` (needs ≥ 7.8.1); upgrade @ladamczyk/qoq-cli';

const findBin = (project) => {
  if (process.env.QOQ_BIN) {
    return process.env.QOQ_BIN;
  }
  for (let dir = resolve(project); ; dir = dirname(dir)) {
    const bin = join(dir, 'node_modules', '.bin', 'qoq');
    if (existsSync(bin)) {
      return bin;
    }
    if (dirname(dir) === dir) {
      return null;
    }
  }
};

// Node runs the bin directly, so a symlinked .bin/qoq and a bare qoq.js both work.
const runBin = (bin, project, args) =>
  spawnSync(process.execPath, [bin, ...args], {
    cwd: project,
    encoding: 'utf8',
    timeout: 30000,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: 'true' },
  });

/**
 * The project's qoq.config as the CLI resolves it; consent.mjs reads `stats`
 * and `learning` from it too. A non-null notice means it couldn't be read.
 * @returns {{ config: Record<string, unknown>, notice: string | null }}
 */
export const resolvedConfig = (project) => {
  const bin = findBin(project);
  if (!bin) {
    return { config: {}, notice: NOTICE };
  }
  // An old CLI reads `config` as a tool name under its default command, which
  // runs checks, so ask its help first: that only prints.
  const help = runBin(bin, project, ['--help']);
  if (
    help.status !== 0 ||
    !help.stdout.split('\n').some((line) => line.trim().startsWith('config '))
  ) {
    return { config: {}, notice: NOTICE };
  }
  const out = runBin(bin, project, ['config', '--json']);
  try {
    const [last] = out.stdout.trim().split('\n').slice(-1);
    const { config } = JSON.parse(last);
    return { config: config ?? {}, notice: null };
  } catch {
    const [why] = (out.stderr || out.error?.message || `exit ${out.status}`).trim().split('\n');
    return { config: {}, notice: `future flags off: \`qoq config --json\` failed (${why})` };
  }
};

/**
 * @returns {{ future: Record<string, unknown>, notice: string | null }}
 */
export const futureFlags = (project) => {
  const { config, notice } = resolvedConfig(project);
  return { future: config.future ?? {}, notice };
};

export const flagOn = (future, key) => future[key] === true;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--project');
  const project = at === -1 ? process.cwd() : args.splice(at, 2)[1];
  const { future, notice } = futureFlags(project);
  const printed = (key) => {
    if (key === 'unstable_skill_agy_transport') {
      return future[key] === 'ipc' ? 'ipc' : 'acp';
    }
    return flagOn(future, key) ? 'on' : 'off';
  };
  const lines = args.map((key) => `${key}: ${printed(key)}`);
  if (notice) {
    lines.push(`notice: ${notice}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}
