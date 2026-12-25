#!/usr/bin/env node
// Keeps a long `qoq execute` safe across compaction. Claude Code hooks, wired on
// the `qoq` entry of .claude-plugin/marketplace.json, not in hooks/hooks.json, which
// `qoq-fullstack` loads too; the model can't run /compact itself.
//
//   compact  SessionStart, matcher `compact`: after a compaction, point the
//            session back at the plan on disk, which holds the run's whole state,
//            and at the rules, which a compaction drops.
//   commit   PostToolUse on Bash: after a `git commit` (a ticket, or a milestone's
//            delivery), when context has reached 70% of the auto-compact window,
//            tell the session to offer the user a /compact at this boundary.
//
// Both print nothing unless a plan under <cwd>/.qoq/plans/ is in progress, so a
// session that isn't executing a plan never sees them. Anything this can't
// determine (no usage yet, an unknown model) is silence too: a missed offer
// costs nothing, auto-compact still runs, and the compact hook still recovers.
//
// Usage: node compact-hook.mjs compact|commit   (the hook payload on stdin)
// Always exits 0: a hook failure must never block a tool call or a session.

import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const THRESHOLD = 70;
const SKILL = process.env.CLAUDE_PLUGIN_ROOT
  ? join(process.env.CLAUDE_PLUGIN_ROOT, 'skills', 'qoq')
  : '<skill>';

const read = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};

// Plans whose index says `Plan status: in-progress`.
export const inProgressPlans = (cwd) => {
  const root = join(cwd, '.qoq', 'plans');
  if (!existsSync(root)) {
    return [];
  }
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(root, d.name))
    .filter((dir) => /^\*\*Plan status:\*\*\s*in-progress\b/m.test(read(join(dir, 'index.md'))));
};

// A window saved with /autocompact (per model) or as `autoCompactWindow`, from the
// first settings file that has one: local, project, user. Undefined on `auto`.
// shortcut: managed settings and the --autocompact flag aren't read, add them if a
// wrong offer is ever reported.
const settingsWindow = (model, cwd, env) => {
  const name = model.replace(/\[1m\]/i, '').replace(/-\d{8}$/, '');
  const files = [
    join(cwd, '.claude', 'settings.local.json'),
    join(cwd, '.claude', 'settings.json'),
    join(env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'settings.json'),
  ];
  for (const file of files) {
    let settings;
    try {
      settings = JSON.parse(read(file) || '{}');
    } catch {
      continue;
    }
    const value = settings?.modelSettings?.[name]?.autoCompactWindow ?? settings?.autoCompactWindow;
    if (value !== undefined) {
      return value >= 100_000 ? value : undefined;
    }
  }
  return undefined;
};

// Where auto-compact fires: the env override, else the user's saved window capped
// at the model's context, else 400K for a model with a native 1M window, else
// 200K. Undefined for a model this doesn't know.
export const compactWindow = (model, env = process.env, cwd = process.cwd()) => {
  const override = Number(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW);
  if (override >= 100_000) {
    return override;
  }
  const [, family, major, minor = '0'] =
    /claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2})\b)?/.exec(model ?? '') ?? [];
  if (!family) {
    return undefined;
  }
  const version = Number(major) + Number(minor) / 10;
  const native1m = { fable: 0, opus: 4.7, sonnet: 5, haiku: 5.5 }[family];
  const is1m = /\[1m\]/i.test(model) || version >= native1m;
  const saved = settingsWindow(model, cwd, env);
  if (saved) {
    return Math.min(saved, is1m ? 1_000_000 : 200_000);
  }
  return is1m ? 400_000 : 200_000;
};

// The last assistant turn's context: input plus both cache reads and writes.
export const lastUsage = (transcript) => {
  const lines = transcript.trimEnd().split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const { message } = JSON.parse(lines[i]);
      const u = message?.usage;
      if (message?.role === 'assistant' && u) {
        const tokens =
          (u.input_tokens ?? 0) +
          (u.cache_read_input_tokens ?? 0) +
          (u.cache_creation_input_tokens ?? 0);
        return { tokens, model: message.model };
      }
    } catch {
      // a partial line at the end of a file still being written
    }
  }
  return undefined;
};

export const run = (mode, payload, env = process.env) => {
  const cwd = payload.cwd ?? process.cwd();
  const plans = inProgressPlans(cwd).map((dir) => relative(cwd, dir));
  if (!plans.length) {
    return '';
  }
  const where = plans.map((p) => `${p}/`).join(', ');

  if (mode === 'compact') {
    return (
      `qoq: a plan is in progress (${where}). If you were running \`qoq execute\`, the compaction ` +
      `lost no progress: the plan files are its state. It did drop the rules. Before the next step, ` +
      `read ${SKILL}/SKILL.md (its Entry already ran, so skip that section) and ` +
      `${SKILL}/references/execute.md, run \`node ${SKILL}/scripts/ticket-brief.mjs <plan>/\`, ` +
      'then carry on from what it prints.'
    );
  }

  if (mode === 'commit' && /\bgit\b[^|;&]*\bcommit\b/.test(payload.tool_input?.command ?? '')) {
    const usage = lastUsage(read(payload.transcript_path ?? ''));
    const window = usage && compactWindow(usage.model, env, cwd);
    const percent = window ? Math.floor((usage.tokens / window) * 100) : 0;
    if (percent >= THRESHOLD) {
      return JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext:
            `qoq: context is at ${percent}% of the auto-compact window, and this commit is a boundary ` +
            `where nothing is in flight. If \`qoq execute\` made it, follow execute.md's compact offer.`,
        },
      });
    }
  }
  return '';
};

// Resolved: through a symlinked skill dir, argv[1] is the link and import.meta.url the target.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const out = run(process.argv[2], JSON.parse(readFileSync(0, 'utf8') || '{}'));
    if (out) {
      process.stdout.write(`${out}\n`);
    }
  } catch {
    // never block the session on a hook error
  }
  process.exit(0);
}
