// The skills an agy role asks for: resolved to the version Claude Code has
// installed, then proven loaded from agy's own transcript. Both transports
// (agy-acp.mjs, agy-bridge.mjs) import it.

import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const HOME = process.env.HOME || '';
const AGY_HOME = path.join(HOME, '.gemini');
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');

// agy reads both, and the first wins when both hold a skill (seen in agy 1.5
// transcripts), so a link there also overrides an old copy in the second.
const AGY_SKILLS_DIRS = (
  process.env.AGY_SKILLS_DIR ||
  ['antigravity-cli/skills', 'config/skills']
    .map((d) => path.join(AGY_HOME, d))
    .join(path.delimiter)
).split(path.delimiter);

const AGY_BRAIN_DIR = process.env.AGY_BRAIN_DIR || path.join(AGY_HOME, 'antigravity-cli/brain');

// One file per link this client made, holding its target. A link that doesn't
// match its record is the user's.
const LINK_RECORDS = path.join(AGY_SKILLS_DIRS[0], '.qoq-links');

const attempt = (read) => {
  try {
    return read();
  } catch {
    return null;
  }
};
const realPath = (file) => attempt(() => fs.realpathSync(file));

const findSkill = (dir, name, depth) => {
  const entries = (attempt(() => fs.readdirSync(dir, { withFileTypes: true })) ?? []).filter(
    (e) => e.isDirectory() && e.name !== 'deprecated'
  );
  if (entries.some((e) => e.name === name) && fs.existsSync(path.join(dir, name, 'SKILL.md'))) {
    return path.join(dir, name);
  }
  if (depth === 0) {
    return null;
  }
  for (const e of entries) {
    const hit = findSkill(path.join(dir, e.name), name, depth - 1);
    if (hit) {
      return hit;
    }
  }
  return null;
};

const installedSkillDir = (name) => {
  const own = path.join(CLAUDE_DIR, 'skills', name);
  if (fs.existsSync(path.join(own, 'SKILL.md'))) {
    return own;
  }
  const registry = path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json');
  const plugins = attempt(() => JSON.parse(fs.readFileSync(registry, 'utf8')).plugins) ?? {};
  // Newest install first: the cache keeps old versions, and their copies share names.
  const installs = Object.values(plugins)
    .flat()
    .sort((a, b) => String(b.lastUpdated ?? '').localeCompare(String(a.lastUpdated ?? '')));
  for (const { installPath } of installs) {
    const hit = installPath && findSkill(path.join(installPath, 'skills'), name, 2);
    if (hit) {
      return hit;
    }
  }
  return null;
};

const filesIn = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) => path.relative(dir, path.join(e.parentPath, e.name)))
    .sort();

const sameSkill = (a, b) =>
  realPath(a) === realPath(b) ||
  attempt(() => {
    const [left, right] = [a, b].map((dir) => filesIn(fs.realpathSync(dir)));
    return (
      left.join('\n') === right.join('\n') &&
      left.every((file) =>
        fs.readFileSync(path.join(a, file)).equals(fs.readFileSync(path.join(b, file)))
      )
    );
  }) === true;

// Makes agy's first folder serve `source`.
/** @returns {'current' | 'linked' | 'blocked'} blocked: something of the user's is in the way */
const linkInstalled = (name, source) => {
  const target = path.join(AGY_SKILLS_DIRS[0], name);
  const record = path.join(LINK_RECORDS, name);
  const present = attempt(() => fs.lstatSync(target));
  const linkedTo = present?.isSymbolicLink() ? fs.readlinkSync(target) : null;
  const ours = linkedTo !== null && linkedTo === attempt(() => fs.readFileSync(record, 'utf8'));

  if (present && (ours ? linkedTo === source : sameSkill(target, source))) {
    return 'current';
  }
  if (present && !ours) {
    return 'blocked';
  }
  try {
    fs.mkdirSync(LINK_RECORDS, { recursive: true });
    if (ours) {
      // Renamed over in one step: the two review axes send at the same time.
      const next = path.join(LINK_RECORDS, `${name}.${process.pid}`);
      fs.symlinkSync(source, next);
      fs.renameSync(next, target);
    } else {
      fs.symlinkSync(source, target);
    }
    fs.writeFileSync(record, source);
    return 'linked';
  } catch {
    return sameSkill(target, source) ? 'current' : 'blocked';
  }
};

/**
 * Where agy finds each requested skill. `stale` ones are used as they are: what
 * holds them is the user's to replace.
 */
export const resolveSkills = (names) => {
  const dirs = {};
  const missing = [];
  const linked = [];
  const stale = [];
  for (const name of names) {
    const installed = installedSkillDir(name);
    const state = installed ? linkInstalled(name, installed) : 'current';
    const first = path.join(AGY_SKILLS_DIRS[0], name);
    const served = AGY_SKILLS_DIRS.map((root) => path.join(root, name)).find((d) =>
      fs.existsSync(d)
    );
    if (state === 'linked') {
      linked.push(name);
    }
    const inTheWay = attempt(() => fs.lstatSync(first)) ? first : served;
    if (state === 'blocked' && inTheWay) {
      stale.push({ name, path: inTheWay, installed });
    }
    if (served) {
      dirs[name] = fs.realpathSync(served);
    } else {
      missing.push(name);
    }
  }
  return { dirs, missing, linked, stale };
};

// agy's transcript, one JSON step a line:
//   USER_INPUT        the prompt, then after </USER_REQUEST> one <SKILL> block per
//                     slash skill: its path, and sometimes "Here are its contents:"
//   PLANNER_RESPONSE  `tool_calls`; call i's result is the step at step_index + 1 + i
const SKILL_BLOCK =
  /<SKILL>[^\n]*path to the skill file is:\n([^\n<]+)(?:<\/SKILL>|\nHere are its contents:\n([\s\S]*?)<\/SKILL>)/g;

// read_file numbers the lines on some models.
const plain = (text) =>
  text
    .replaceAll('\r\n', '\n')
    .replaceAll(/^\d+: ?/gm, '')
    .trim();
const withoutFrontmatter = (text) => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

const readSteps = (conversationId) => {
  const file = path.join(
    AGY_BRAIN_DIR,
    conversationId,
    '.system_generated/logs/transcript_full.jsonl'
  );
  return fs
    .readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
};

// The log holds this prompt and the answer that ended it, so an absent read is
// an absent read and not a line still to be written.
const isComplete = (steps, prompt) => {
  const asked = steps.findLastIndex(
    (s) => s.type === 'USER_INPUT' && String(s.content).includes(`[TASK]\n${prompt}`)
  );
  const last = steps.at(-1);
  return (
    asked !== -1 &&
    asked < steps.length - 1 &&
    last.type === 'PLANNER_RESPONSE' &&
    last.status === 'DONE' &&
    Boolean(last.content) &&
    !last.tool_calls?.length
  );
};

/** What one tool call did for the skill: 'loaded', 'unclear', or null when it did nothing. */
const callEffect = ({ call, result, name, skillFile, skillText }) => {
  if (!JSON.stringify(call.args ?? '').includes(`${name}/SKILL.md`)) {
    return null;
  }
  const file = call.args.Path;
  if (call.name !== 'read_file' || typeof file !== 'string' || !path.isAbsolute(file)) {
    return 'unclear'; // `cat`, a subagent's brief: it may have loaded it.
  }
  if (realPath(file) !== skillFile || ['ERROR', 'CANCELED'].includes(result?.status)) {
    return null;
  }
  const whole =
    result?.status === 'DONE' && plain(String(result.content)).includes(plain(skillText));
  return whole ? 'loaded' : 'unclear';
};

const blockEffect = ([, file, contents], { name, skillFile, skillText }) => {
  if (path.basename(path.dirname(file)) !== name) {
    return null;
  }
  if (contents === undefined || realPath(file) !== skillFile) {
    return 'offered';
  }
  const whole = plain(contents).includes(plain(withoutFrontmatter(skillText)));
  return whole ? 'loaded' : 'unclear';
};

const skillState = (steps, name, dir) => {
  const skillFile = realPath(path.join(dir, 'SKILL.md'));
  const skillText = skillFile && attempt(() => fs.readFileSync(skillFile, 'utf8'));
  if (!skillText) {
    return 'unknown';
  }
  const skill = { name, skillFile, skillText };
  const byIndex = new Map(steps.map((s) => [s.step_index, s]));
  const effects = steps.flatMap((step) => {
    if (step.type === 'USER_INPUT') {
      const text = String(step.content);
      const added = text.slice(text.lastIndexOf('</USER_REQUEST>'));
      return [...added.matchAll(SKILL_BLOCK)].map((block) => blockEffect(block, skill));
    }
    return (step.tool_calls ?? []).map((call, i) =>
      callEffect({ call, result: byIndex.get(step.step_index + 1 + i), ...skill })
    );
  });
  if (effects.includes('loaded')) {
    return 'loaded';
  }
  // No block at all means a format this file doesn't know, so it proves nothing.
  return effects.includes('unclear') || !effects.includes('offered') ? 'unknown' : 'notLoaded';
};

const FLUSH_WAIT_MS = 2000;
const POLL_MS = 100;

/**
 * Sorts the resolved skills by what the transcript of a finished turn proves.
 * Anything it can't read is `unknown`, never a failure.
 */
export const proveSkills = async ({ conversationId, prompt, dirs }) => {
  const proof = { loaded: [], notLoaded: [], unknown: [] };
  const names = Object.keys(dirs);
  if (names.length === 0) {
    return proof;
  }
  const deadline = Date.now() + FLUSH_WAIT_MS;
  let steps = null;
  let complete;
  do {
    if (steps) {
      await sleep(POLL_MS);
    }
    steps = attempt(() => readSteps(String(conversationId)));
    complete = attempt(() => isComplete(steps, String(prompt).trim())) === true;
  } while (steps && !complete && Date.now() < deadline);

  for (const name of names) {
    const state = complete ? attempt(() => skillState(steps, name, dirs[name])) : null;
    proof[state ?? 'unknown'].push(name);
  }
  return proof;
};
