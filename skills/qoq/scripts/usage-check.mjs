#!/usr/bin/env node
// How much of the Claude and agy limits is left, and may `execute` spend it?
//
// `qoq execute` runs one ticket after another unattended, so it asks this before
// each ticket. A script rather than prose, because an eyeballed "looks fine"
// over a number the model never fetched reads the same as a real check.
//
// Usage:   node usage-check.mjs [--session-limit[-cc|-agy] <pct>]
//                              [--weekly-limit[-cc|-agy] <pct>] [--check claude,agy]
//   A plain flag caps both engines; -cc (Claude) or -agy caps one and wins over
//   the plain flag. An engine with no flag is not checked; an engine with one
//   flag gets 100 for the other window.
//   --check   the engines still gated this run. Default `claude`.
//
// Exit code: 0 proceed, 1 an engine reached its limit, 2 usage error.
// stdout is one line per window, then per engine `LIMIT REACHED: <engine> …`
// (over the user's ceiling), `USED UP: <engine> …` (nothing left), or
// `<engine> usage unavailable: …`.
//
// A failed read is not a stop: the account's real limits enforce themselves.

import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
// execute's agy roles (sheriff, review) all run on a Gemini model.
const AGY_GROUP = 'Gemini Models';
const SUFFIX = { claude: 'cc', agy: 'agy' };
const WINDOWS = [
  { key: 'five_hour', flag: 'session-limit', bucket: '5h', label: 'session (5h)' },
  { key: 'seven_day', flag: 'weekly-limit', bucket: 'weekly', label: 'weekly (7d)' },
];

// Number(), not parseInt: parseInt('90abc') is 90, and a typo that silently
// becomes a valid ceiling is the one failure this script exists to stop. Above
// 100 the gate could never fire; below 0 it always would. Both are typos — as
// is the empty string, which Number() would otherwise turn into a pause-always
// 0 rather than the mistake it is.
export const parseLimit = (name, value) => {
  if (value === undefined) {
    return 100;
  }
  const parsed = value.trim() === '' ? NaN : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    throw new Error(`--${name} must be a percentage between 0 and 100 (got "${value}")`);
  }
  return parsed;
};

const FLAGS = [...WINDOWS.flatMap(({ flag }) => [flag, `${flag}-cc`, `${flag}-agy`]), 'check'].map(
  (name) => `--${name}`
);

// A misspelled flag must not read as "no limit".
export const parseArgs = (args) => {
  const given = {};
  for (let index = 0; index < args.length; index += 2) {
    if (!FLAGS.includes(args[index])) {
      throw new Error(`unknown argument "${args[index]}"`);
    }
    given[args[index].slice(2)] = args[index + 1] ?? '';
  }
  const check = (given.check ?? 'claude').split(',').filter(Boolean);
  const unknown = check.find((engine) => !SUFFIX[engine]);
  if (unknown) {
    throw new Error(`--check takes claude and agy (got "${unknown}")`);
  }
  // Every value is validated, checked engine or not, so a typo fails at once.
  Object.entries(given)
    .filter(([name]) => name !== 'check')
    .forEach(([name, value]) => parseLimit(name, value));

  return Object.fromEntries(
    check.flatMap((engine) => {
      const raw = WINDOWS.map(({ flag }) => [
        flag,
        given[`${flag}-${SUFFIX[engine]}`] ?? given[flag],
      ]);
      return raw.every(([, value]) => value === undefined)
        ? []
        : [[engine, raw.map(([flag, value]) => parseLimit(flag, value))]];
    })
  );
};

// At the limit counts as reached: a ceiling of 80 means execution stops having
// spent 80%, not after overrunning it. `limits` is [session, weekly].
export const verdict = (engine, usage, limits) => {
  const windows = WINDOWS.map(({ key, label }, index) => ({
    label,
    used: usage[key].utilization,
    limit: limits[index],
  }));
  const lines = windows.map(
    ({ label, used, limit }) =>
      `${engine} ${label}: ${used}% used of ${limit}% allowed — ${Math.max(0, limit - used)}% headroom`
  );
  const reached = windows.filter(({ used, limit }) => used >= limit);
  if (reached.length) {
    const kind = reached.some(({ used }) => used >= 100) ? 'USED UP' : 'LIMIT REACHED';
    lines.push(`${kind}: ${engine} ${reached.map(({ label }) => label).join(', ')}`);
  }
  return { ok: reached.length === 0, lines };
};

// agy reports what remains, per model group. Floored, after trimming float
// noise, so 99.9% used is not yet "used up".
export const agyUsage = (raw) => {
  const group = JSON.parse(raw).command.data.groups.find(({ name }) => name === AGY_GROUP);
  return Object.fromEntries(
    WINDOWS.map(({ key, bucket }) => {
      const found = group?.buckets.find(({ window }) => window === bucket);
      if (typeof found?.remaining_fraction !== 'number') {
        throw new Error(`no ${bucket} quota for "${AGY_GROUP}" in agy /usage`);
      }
      const used = Math.floor(Math.round((1 - found.remaining_fraction) * 1e8) / 1e6);
      return [key, { utilization: used }];
    })
  );
};

const loadToken = () => {
  const fromEnv = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  if (fromEnv) {
    return fromEnv;
  }
  const path = join(homedir(), '.claude', '.credentials.json');
  return JSON.parse(readFileSync(path, 'utf8')).claudeAiOauth.accessToken;
};

const fetchUsage = async (token) => {
  const res = await fetch(USAGE_URL, {
    headers: { Authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20' },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? `${res.status} ${res.statusText} — token may be expired, run \`claude\` once to refresh it`
        : `${res.status} ${res.statusText}`
    );
  }
  return res.json();
};

// `/usage` makes no model call and saves no conversation.
const fetchAgyUsage = () => {
  const run = spawnSync(process.env.AGY_BIN || 'agy', ['-p=/usage', '--output-format', 'json'], {
    encoding: 'utf8',
    timeout: 60000,
  });
  if (run.error || run.status !== 0) {
    const why = run.error ? run.error.code : `exited ${run.status}`;
    throw new Error(`agy /usage ${why}`);
  }
  return agyUsage(run.stdout);
};

const READ = { claude: () => fetchUsage(loadToken()), agy: fetchAgyUsage };

// import.meta.url is realpath'd and argv[1] isn't, so compare real paths: through
// the .claude/skills/qoq symlink this block otherwise never runs and the gate
// exits 0 with nothing on stdout.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  let engines;
  try {
    engines = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`usage-check: ${error.message}\n`);
    process.exit(2);
  }

  let reached = false;
  for (const [engine, limits] of Object.entries(engines)) {
    try {
      const { ok, lines } = verdict(engine, await READ[engine](), limits);
      process.stdout.write(`${lines.join('\n')}\n`);
      reached ||= !ok;
    } catch (error) {
      process.stdout.write(`${engine} usage unavailable: ${error.message}\n`);
    }
  }
  process.exit(reached ? 1 : 0);
}
