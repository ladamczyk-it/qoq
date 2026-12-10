// The engines map: which roles run on Antigravity (`agy`) this run, decided
// once per top-level command by entry.mjs and never again. references/agy.md
// owns what the main thread does with it.
//
// A role is on when its `future.unstable_skill_agy_<role>` key is `true` in the
// qoq.config source text (read, never evaluated, like every other future key),
// or when the user typed `--agy` on a command that takes it. A role the command
// never runs stays off.
//
// Then one probe, only if a role is on, with no daemon and no question:
//   - agy's command allowlist must hold read-only heads only. agy stands in for
//     agents agent-guard.mjs fences, and an allowlisted `npm install` or
//     `git stash` would run unasked. Its matching is by prefix, so `find`
//     (agent-guard refuses its -delete/-exec itself) can't be allowed here.
//   - `agy --version` must run. The bridge's own `status` boots a daemon and
//     never touches agy, so it can't answer this.
// A failed probe turns every role off for the run, with one line saying why.
//
// agy runs over agy-acp.mjs (`agy acp`, no daemon) unless
// `future.unstable_skill_agy_transport: 'ipc'` asks for the IPC bridge, kept to
// compare the two. ACP also needs `agy acp --help` to run; without it the run
// drops to the bridge, with a line.
// Sign-in isn't probed: AUTH_ERROR arrives on the first call, and agy.md
// downgrades the run there.

import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { GIT_READ, READ_ONLY } from './agent-guard.mjs';

const ROLES = {
  plan: ['explore', 'architect'],
  replan: ['explore', 'architect'],
  review: ['review'],
  sheriff: ['sheriff'],
  execute: ['sheriff', 'review'],
};
const TAKES_FLAG = ['plan', 'replan', 'review', 'sheriff'];

const AGY_READ_ONLY = [
  ...READ_ONLY.filter((head) => head !== 'find'),
  ...GIT_READ.map((sub) => `git ${sub}`),
];

const configSource = (project) => {
  try {
    const file = readdirSync(project).find((name) => /^qoq\.config\.[cm]?[jt]s$/.test(name));
    return file ? readFileSync(join(project, file), 'utf8') : '';
  } catch {
    return '';
  }
};

// `command(npm install)` → `npm install`; rules of other kinds aren't shell.
const unsafeAllowed = (home) => {
  let allow;
  try {
    // AGY_SETTINGS points the evals at a fixture allowlist without moving HOME,
    // which Claude Code itself needs.
    const settings =
      process.env.AGY_SETTINGS ?? join(home, '.gemini', 'antigravity-cli', 'settings.json');
    allow = JSON.parse(readFileSync(settings, 'utf8')).permissions?.allow ?? [];
  } catch {
    return [];
  }
  return allow
    .flatMap((rule) => rule.match(/^command\((.+)\)$/)?.slice(1) ?? [])
    .filter((head) => !AGY_READ_ONLY.includes(head.trim()));
};

const transportOf = (source) =>
  /unstable_skill_agy_transport\s*:\s*['"`]ipc['"`]/.test(source) ? 'ipc' : 'acp';

// Only after the bridge probe passed: a failed acp falls back to ipc, not Claude.
const probeAcp = (agyBin) => {
  if (!existsSync(fileURLToPath(new URL('agy-acp.mjs', import.meta.url)))) {
    return 'ACP_CLIENT_MISSING';
  }
  const help = spawnSync(agyBin, ['acp', '--help'], { encoding: 'utf8', timeout: 15000 });
  return help.error || help.status !== 0 ? `${agyBin} acp --help failed` : null;
};

const probe = ({ home, agyBin }) => {
  const bridge = fileURLToPath(new URL('agy-bridge.mjs', import.meta.url));
  if (!existsSync(bridge)) {
    return `BRIDGE_MISSING: ${bridge}`;
  }
  const unsafe = unsafeAllowed(home);
  if (unsafe.length > 0) {
    return `UNSAFE_ALLOWLIST: agy may run ${unsafe.join(', ')} — trim ~/.gemini/antigravity-cli/settings.json permissions.allow to read-only commands`;
  }
  const version = spawnSync(agyBin, ['--version'], { encoding: 'utf8', timeout: 15000 });
  if (version.error || version.status !== 0) {
    const why = version.error ? version.error.code : `exited ${version.status}`;
    return `BINARY_NOT_FOUND: ${agyBin} --version ${why}`;
  }
  return null;
};

/**
 * @returns {string[] | null} the `engines` section's body, or null when no
 * role is on — flags off prints nothing, so the run reads as it always did.
 */
export const engines = ({
  project,
  command,
  agy = false,
  home = homedir(),
  agyBin = process.env.AGY_BIN || 'agy',
}) => {
  if (agy && !TAKES_FLAG.includes(command)) {
    return [
      `\`--agy\` is not a flag of \`${command}\`: it takes its roles from qoq.config's future.unstable_skill_agy_* keys only.`,
      'ACTION: tell the user that once, then run the command on the map above (no map above means every role runs on Claude).',
    ];
  }

  const source = configSource(project);
  const on = (ROLES[command] ?? []).filter(
    (role) => agy || new RegExp(`unstable_skill_agy_${role}\\s*:\\s*true`).test(source)
  );

  if (on.length === 0) {
    return null;
  }

  const failure = probe({ home, agyBin });
  if (failure) {
    return [
      `agy unavailable (${failure}): ${on.join(' and ')} run on Claude this run.`,
      'ACTION: print the line above once, as it is, and dispatch the native agents. Never ask: a gate never waits on an optional helper.',
    ];
  }

  const transport = [];
  if (transportOf(source) === 'ipc') {
    transport.push('transport: ipc');
  } else {
    const acpFailure = probeAcp(agyBin);
    if (acpFailure) {
      transport.push(`transport: ipc — agy acp unavailable (${acpFailure})`);
    }
  }

  const runId = randomBytes(4).toString('hex');
  return [
    on.map((role) => `${role}: agy`).join(' · '),
    ...transport,
    `run id: ${runId} — every session is qoq-${runId}-<name>`,
    "ACTION: read references/agy.md before the first agy dispatch. This map is the run's: pass it to every inner command, never re-run this, and replace any engines section printed before it.",
  ];
};
