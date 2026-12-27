// The skills an agy role asks for: linked from what Claude Code has installed,
// never over something of the user's, and proven loaded from agy's transcript.
// Everything runs in a temporary folder.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { classify, ROLES } from '../../../skills/qoq/scripts/agy-validate.mjs';
import { fileTranscript } from './agy-transcripts.fixture.mjs';

interface IStep {
  type: string;
  status: string;
  content?: string;
  tool_calls?: { name: string; args: Record<string, string> }[];
}

interface IEnvelope {
  status: string;
  skillsLinked: string[];
  skillsStale: { name: string }[];
  skillsLoaded: string[];
  skillsNotLoaded: string[];
  skillsUnknown: string[];
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-skills-test-'));
const claude = path.join(tmp, 'claude');
const first = path.join(tmp, 'agy-skills');
const second = path.join(tmp, 'config-skills');
const brain = path.join(tmp, 'brain');
const env = {
  AGY_SKILLS_DIR: [first, second].join(path.delimiter),
  AGY_BRAIN_DIR: brain,
  CLAUDE_CONFIG_DIR: claude,
};
for (const [key, value] of Object.entries(env)) {
  vi.stubEnv(key, value);
}
const { proveSkills, resolveSkills } = await import('../../../skills/qoq/scripts/agy-skills.mjs');

const skillText = (body: string): string => `---\nname: design\ndescription: d\n---\n\n${body}\n`;
const writeSkill = (dir: string, body: string): string => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), skillText(body));
  return dir;
};
const install = (version: string): string => {
  const installPath = path.join(claude, 'plugins', 'cache', version);
  const dir = writeSkill(path.join(installPath, 'skills', 'design'), `# Design ${version}`);
  fs.writeFileSync(
    path.join(claude, 'plugins', 'installed_plugins.json'),
    JSON.stringify({ plugins: { 'p@m': [{ installPath, lastUpdated: version }] } })
  );
  return dir;
};
const link = path.join(first, 'design');

// As agy shows a file to some models: every line after the header numbered.
const numberLines = (steps: IStep[]): IStep[] =>
  steps.map((step) => ({
    ...step,
    content: step.content?.replace(/(?<=of 9\n)[\s\S]*/, (text) =>
      text
        .split('\n')
        .map((line, i) => `${i + 1}: ${line}`)
        .join('\n')
    ),
  }));

beforeEach(() => {
  for (const dir of [claude, first, second, brain]) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

afterAll(() => {
  vi.unstubAllEnvs();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('resolveSkills', () => {
  it('links the installed version in the first folder, over an old copy in the second', () => {
    const installed = install('1.0.0');
    const old = writeSkill(path.join(second, 'design'), '# Old');

    const resolved = resolveSkills(['design']);

    expect(resolved.dirs).toStrictEqual({ design: fs.realpathSync(installed) });
    expect(resolved.linked).toStrictEqual(['design']);
    expect(resolved.stale).toStrictEqual([]);
    expect(fs.readFileSync(path.join(old, 'SKILL.md'), 'utf8')).toBe(skillText('# Old'));
  });

  it('moves its own link when the plugin version changes, though the old one is still there', () => {
    install('1.0.0');
    resolveSkills(['design']);
    const updated = install('2.0.0');

    expect(resolveSkills(['design']).linked).toStrictEqual(['design']);
    expect(fs.readlinkSync(link)).toBe(updated);
    expect(resolveSkills(['design']).linked).toStrictEqual([]);
  });

  it("reports a real folder as stale and leaves it, and agy's version is what it resolves to", () => {
    const installed = install('1.0.0');
    writeSkill(link, '# Mine');

    const resolved = resolveSkills(['design']);

    expect(resolved.stale).toStrictEqual([{ name: 'design', path: link, installed }]);
    expect(resolved.dirs).toStrictEqual({ design: fs.realpathSync(link) });
    expect(fs.lstatSync(link).isDirectory()).toBe(true);
    expect(fs.readFileSync(path.join(link, 'SKILL.md'), 'utf8')).toBe(skillText('# Mine'));
  });

  it.each([
    ['another version', (target: string) => writeSkill(target, '# Theirs')],
    ['a target that is gone', (target: string) => target],
  ] as const)("reports a link it didn't make as stale and leaves it: %s", (_kind, prepare) => {
    install('1.0.0');
    const target = prepare(path.join(claude, 'elsewhere'));
    fs.mkdirSync(first, { recursive: true });
    fs.symlinkSync(target, link);

    expect(resolveSkills(['design']).stale.map((s) => s.path)).toStrictEqual([link]);
    expect(fs.readlinkSync(link)).toBe(target);
  });

  it('a link the user has since pointed elsewhere is theirs', () => {
    install('1.0.0');
    resolveSkills(['design']);
    const theirs = writeSkill(path.join(claude, 'elsewhere'), '# Theirs');
    fs.rmSync(link);
    fs.symlinkSync(theirs, link);

    expect(resolveSkills(['design']).stale).toHaveLength(1);
    expect(fs.readlinkSync(link)).toBe(theirs);
  });

  it('a copy identical to the installed version is not stale; one differing in another file is', () => {
    const installed = install('1.0.0');
    writeSkill(link, '# Design 1.0.0');
    expect(resolveSkills(['design']).stale).toStrictEqual([]);

    fs.writeFileSync(path.join(installed, 'DEEPER.md'), 'more');
    expect(resolveSkills(['design']).stale).toHaveLength(1);
  });

  it('without an installed version agy keeps what it has, and nothing anywhere is missing', () => {
    writeSkill(path.join(second, 'design'), '# Only here');

    const resolved = resolveSkills(['design', 'nope']);

    expect(Object.keys(resolved.dirs)).toStrictEqual(['design']);
    expect(resolved.missing).toStrictEqual(['nope']);
    expect(resolved.stale).toStrictEqual([]);
  });
});

describe('proveSkills', () => {
  const prompt = 'Design it.';
  const prove = async (
    fixture: string,
    edit?: (steps: IStep[]) => IStep[]
  ): Promise<Record<string, string[]>> => {
    install('1.0.0');
    const { dirs } = resolveSkills(['design']);
    fileTranscript({
      fixture,
      brain,
      conversationId: 'c1',
      prompt: `/design [REQUIRED SKILLS]\n\n[TASK]\n${prompt}`,
      skillDir: link,
      edit,
    });
    return proveSkills({ conversationId: 'c1', prompt, dirs });
  };
  const loaded = { loaded: ['design'], notLoaded: [], unknown: [] };
  const notLoaded = { loaded: [], notLoaded: ['design'], unknown: [] };
  const unknown = { loaded: [], notLoaded: [], unknown: ['design'] };

  it.each(['inserted', 'read'] as const)('%s: the contents reached the model', async (fixture) => {
    await expect(prove(fixture)).resolves.toStrictEqual(loaded);
  });

  it('a read whose lines agy numbered counts', async () => {
    await expect(prove('read', numberLines)).resolves.toStrictEqual(loaded);
  });

  it.each(['not-loaded', 'read-failed'] as const)(
    '%s: a path in the prompt and a mention are not a load',
    async (fixture) => {
      await expect(prove(fixture)).resolves.toStrictEqual(notLoaded);
    }
  );

  it('an old copy, inserted or read, is not the installed skill', async () => {
    const old = writeSkill(path.join(second, 'design'), '# Old');
    const swap = (steps: IStep[]): IStep[] =>
      JSON.parse(
        JSON.stringify(steps).replaceAll(link, old).replaceAll('Design 1.0.0', 'Old')
      ) as IStep[];
    await expect(prove('inserted', swap)).resolves.toStrictEqual(notLoaded);
    await expect(prove('read', swap)).resolves.toStrictEqual(notLoaded);
  });

  it.each([
    [
      'a partial read',
      'read',
      (steps: IStep[]) =>
        steps.map((s) => ({ ...s, content: s.content?.replace('# Design 1.0.0', '') })),
    ],
    [
      'the skill opened with a shell command',
      'read',
      (steps: IStep[]) =>
        steps.map((s) => ({
          ...s,
          tool_calls: s.tool_calls?.map((c) => ({
            name: 'run_command',
            args: { CommandLine: `cat ${c.args['Path']}` },
          })),
        })),
    ],
    [
      'a skill block in a new format',
      'not-loaded',
      (steps: IStep[]) =>
        steps.map((s) => ({ ...s, content: s.content?.replaceAll('SKILL>', 'NEW>') })),
    ],
    ['a turn still being written', 'not-loaded', (steps: IStep[]) => steps.slice(0, -1)],
    ['another prompt only', 'not-loaded', (steps: IStep[]) => steps.slice(1)],
  ] as const)('unknown, never a failure: %s', async (_name, fixture, edit) => {
    await expect(prove(fixture, edit)).resolves.toStrictEqual(unknown);
  });

  it('a missing or unreadable log is unknown', async () => {
    install('1.0.0');
    const { dirs } = resolveSkills(['design']);
    await expect(proveSkills({ conversationId: 'none', prompt, dirs })).resolves.toStrictEqual(
      unknown
    );
    const logs = path.join(brain, 'c2', '.system_generated', 'logs');
    fs.mkdirSync(logs, { recursive: true });
    fs.writeFileSync(path.join(logs, 'transcript_full.jsonl'), 'not json\n');
    await expect(proveSkills({ conversationId: 'c2', prompt, dirs })).resolves.toStrictEqual(
      unknown
    );
  });
});

describe.each(['agy-acp', 'agy-bridge'] as const)('%s', (client) => {
  const script = fileURLToPath(
    new URL(`../../../skills/qoq/scripts/${client}.mjs`, import.meta.url)
  );
  const mock = fileURLToPath(new URL('agy-bridge.mock-agy.mjs', import.meta.url));
  const verdict = (fixture: string, followup = false): { envelope: IEnvelope; text: string } => {
    install('1.0.0');
    const session = `skills-${client}-${fixture}-${process.pid}`;
    const options = {
      env: { ...process.env, AGY_BIN: mock, MOCK_SCENARIO: 'valid', MOCK_TRANSCRIPT: fixture },
    };
    const input = JSON.stringify({
      cwd: tmp,
      prompt: 'You are `qoq-architect`.',
      skills: ['design'],
    });
    try {
      const stdout = execFileSync('node', [script, '--session', session, 'send', '--stdin'], {
        ...options,
        input,
        stdio: ['pipe', 'pipe', 'ignore'],
      }).toString();
      const text = classify(stdout, {
        role: 'architect',
        mode: undefined,
        cwd: undefined,
        keep: undefined,
        followup,
      });
      return { envelope: JSON.parse(stdout) as IEnvelope, text };
    } finally {
      execFileSync('node', [script, '--session', session, 'close'], options);
      fs.rmSync(`/tmp/claude-agy-ipc-${session}.log`, { force: true });
    }
  };

  it('a loaded skill is in the envelope and the return is used', () => {
    const { envelope, text } = verdict('read');
    expect(envelope.skillsLinked).toStrictEqual(['design']);
    expect(envelope.skillsStale).toStrictEqual([]);
    expect(envelope.skillsLoaded).toStrictEqual(['design']);
    expect(text).toMatch(/^verdict: use/);
    expect(text).not.toMatch(/^skills:/m);
  });

  it('one not loaded gets the one follow-up, then the fallback', () => {
    const { envelope, text } = verdict('not-loaded');
    expect(envelope.skillsNotLoaded).toStrictEqual(['design']);
    expect(text).toMatch(/^verdict: followup\ncode: SKILL_NOT_LOADED\n/);
    expect(verdict('not-loaded', true).text).toMatch(
      /^verdict: fallback\ncode: SKILL_NOT_LOADED\n/
    );
  });

  it('with no transcript the return is used, and the verdict says the load is unknown', () => {
    const { envelope, text } = verdict('');
    expect(envelope.skillsUnknown).toStrictEqual(['design']);
    expect(text).toMatch(/^verdict: use\n[\s\S]*^skills: design load unknown\n---$/m);
  });
});

describe("a role's skills", () => {
  const read = (file: string): string =>
    fs.readFileSync(new URL(`../../../skills/qoq/${file}`, import.meta.url), 'utf8');
  const listed = new Map(
    [...read('references/agy.md').matchAll(/^\| `([a-z-]+)` +\| `(\[.*?\])` +\|/gm)].map(
      ([, role = '', skills = '']) => [role, JSON.parse(skills) as string[]]
    )
  );
  // Explore has no agent file.
  const agents: Record<string, string> = {
    sheriff: 'sheriff',
    'review-spec': 'reviewer',
    'review-standards': 'reviewer',
    'test-advisor': 'test-advisor',
    architect: 'architect',
  };

  it('agy.md lists every role', () => {
    expect([...listed.keys()].toSorted()).toStrictEqual(Object.keys(ROLES).toSorted());
    expect([...Object.keys(agents), 'explore'].toSorted()).toStrictEqual(
      Object.keys(ROLES).toSorted()
    );
    expect(listed.get('explore')).toStrictEqual([]);
  });

  it.each(Object.entries(agents))("%s: agy.md lists the agent file's skills", (role, agent) => {
    const [, frontmatter = ''] = read(`agents/qoq-${agent}.md`).split(/^---$/m);
    const preloaded = [...frontmatter.matchAll(/^ +- ([\w:-]+)$/gm)].map(([, name]) => name);
    expect(listed.get(role)).toStrictEqual(preloaded);
  });
});
