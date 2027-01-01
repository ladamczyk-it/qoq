// What `learn.mjs` writes between `prepare` and `post`, where, and what it
// sends with it: drafts, bug report defaults, the `gh` host and consent.

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  createSandbox,
  removeSandbox,
  sandbox,
  type TRunOptions,
  run,
  calls,
  FLAGS,
  prepare,
  draftsDir,
  draftOf,
  post,
  creations,
  type TDraft,
  edit,
  duplicate,
} from './learn-issues.fixture.ts';

beforeEach(createSandbox);
afterEach(removeSandbox);

describe('learn drafts', () => {
  it('refuses a draft outside its directory, a symlink out of it, and a second post', () => {
    const preview = prepare('bug');
    const draft = readFileSync(draftOf(preview), 'utf8');
    const outside = join(sandbox.project, '.qoq', 'learn-evil');
    mkdirSync(outside);
    const external = join(outside, 'draft.json');
    writeFileSync(external, draft);
    const linked = join(draftsDir(), 'linked.json');
    symlinkSync(external, linked);

    expect(run(['post', external]).status).toBe(2);
    expect(run(['post', linked]).status).toBe(2);
    expect(run(['post', join(draftsDir(), 'nothing.json')]).status).toBe(2);
    expect(run(['post']).status).toBe(2);
    expect(readFileSync(external, 'utf8')).toBe(draft);
    expect(calls()).toStrictEqual([]);

    expect(post(preview).status).toBe(0);
    const handled = calls().length;
    expect(post(preview).status).toBe(2);
    expect(calls()).toHaveLength(handled);
  });

  // Reading a pipe nobody writes to never returns, so a `post` that opens the
  // file before looking where it is gets killed by the timeout instead.
  it('never reads a file outside its directory', () => {
    prepare('bug');
    const pipe = join(sandbox.tmp, 'pipe.json');
    spawnSync('mkfifo', [pipe]);

    expect(statSync(pipe).isFIFO()).toBe(true);
    expect(run(['post', pipe], { timeout: 5000 }).status).toBe(2);
  });

  it.each([
    ['malformed JSON', '{'],
    ['null', 'null'],
  ])('refuses a draft holding %s', (_, content) => {
    const preview = prepare('bug');
    writeFileSync(draftOf(preview), content);

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it.each<[string, (draft: TDraft) => void]>([
    [
      'title',
      (draft) => {
        draft.title = '[Learning]: see src/api';
      },
    ],
    [
      'formParams',
      (draft) => {
        draft.formParams.incident = 'see src/api';
      },
    ],
  ])('refuses a retro whose %s was edited to hold project detail', (_, change) => {
    const preview = prepare('retro');
    edit(draftOf(preview), change);

    expect(post(preview).status).toBe(3);
    expect(calls()).toStrictEqual([]);
  });

  it('builds the body from the fields, whatever body the draft was given', () => {
    const preview = prepare('retro');

    expect(readFileSync(draftOf(preview), 'utf8')).not.toContain('"body"');

    edit(draftOf(preview), (draft) => {
      draft.body = 'see src/api';
    });

    expect(post(preview).status).toBe(0);
    expect(creations()[0]?.stdin).toMatch(/^### Kind\n\nretro\n/);
    expect(creations()[0]?.stdin).not.toContain('src/api');
  });

  it.each<['retro' | 'unstable', string, unknown]>([
    ['retro', 'extra', 'see src/api'],
    ['retro', 'kind', 'unstable'],
    ['retro', 'source', 'see src/api'],
    ['retro', 'source', ['qoq-reviewer']],
    ['retro', 'category', 'malformed'],
    ['retro', 'version', 'src/api'],
    ['retro', 'incident', ['see src/api']],
    ['retro', 'coverage', 'see src/api'],
    ['retro', 'coverage', 'missing, planned: src/api'],
    ['retro', 'coverage', 'missing, rule: scripts/check.mjs, planned: unknown'],
    ['retro', 'coverage', 'broken, planned: unknown'],
    ['retro', 'coverage', 'broken, rule: scripts/nope.mjs, planned: unknown'],
    ['unstable', 'coverage', 'missing, planned: unknown'],
    ['unstable', 'source', 'Agy Review'],
  ])('refuses a %s draft whose %s was edited to %j', (kind, field, value) => {
    const preview = prepare(kind);
    edit(draftOf(preview), (draft) => {
      (draft.formParams as Record<string, unknown>)[field] = value;
    });

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it.each([
    ['bug', '[Bug]: '],
    ['retro', '[Learning]: '],
  ] as const)('refuses a %s draft whose title outgrew what prepare takes', (kind, prefix) => {
    const longest = prepare(kind);
    const tooLong = prepare(kind);
    edit(draftOf(longest), (draft) => {
      draft.title = `${prefix}${'a '.repeat(60)}`;
    });
    edit(draftOf(tooLong), (draft) => {
      draft.title = `${prefix}${'a '.repeat(60)}a`;
    });

    expect(post(tooLong).status).toBe(2);
    expect(calls()).toStrictEqual([]);
    expect(post(longest).status).toBe(0);
  });

  it('refuses an otherwise valid draft of another version', () => {
    const preview = prepare('bug');
    edit(draftOf(preview), (draft) => {
      draft.version = 2;
    });

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it('keeps drafts private and prunes the ones older than a day', () => {
    const old = draftOf(prepare('bug'));
    const recent = draftOf(prepare('bug'));
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
    utimesSync(old, hoursAgo(25), hoursAgo(25));
    utimesSync(recent, hoursAgo(23), hoursAgo(23));

    const newest = draftOf(prepare('bug'));

    expect(statSync(draftsDir()).mode & 0o777).toBe(0o700);
    expect(statSync(newest).mode & 0o777).toBe(0o600);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(recent)).toBe(true);
  });
});

const BUG_FLAGS = Object.entries(FLAGS.bug).flatMap(([name, value]) => [`--${name}`, value]);

describe('learn drafts directory', () => {
  it("keeps drafts in the project's .qoq/learn, named by --project or the cwd", () => {
    const here = run(['prepare', '--kind', 'bug', ...BUG_FLAGS], { cwd: sandbox.home });

    expect(dirname(draftOf(prepare('bug', {}, { cwd: sandbox.root })))).toBe(draftsDir());
    expect(dirname(draftOf(here))).toBe(draftsDir(sandbox.home));
    expect(readFileSync(join(draftsDir(), '.gitignore'), 'utf8')).toBe('*\n');
    expect(post(here, { cwd: sandbox.root }).stdout).toMatch(/^created /);
  });

  it('refuses to prepare or post through a symlinked folder', () => {
    const preview = prepare('bug');
    const real = join(sandbox.root, 'elsewhere', '.qoq', 'learn');
    mkdirSync(dirname(real), { recursive: true });
    renameSync(draftsDir(), real);
    symlinkSync(real, draftsDir());

    expect(prepare('bug').status).toBe(2);
    expect(post(preview).status).toBe(2);
    expect(readdirSync(real).filter((name) => name.endsWith('.json'))).toHaveLength(1);
    expect(calls()).toStrictEqual([]);
  });

  it('refuses a symlinked .qoq, writing and deleting nothing through it', () => {
    const preview = prepare('bug');
    const elsewhere = join(sandbox.root, 'elsewhere', '.qoq');
    const dayOld = new Date(Date.now() - 25 * 60 * 60 * 1000);
    utimesSync(draftOf(preview), dayOld, dayOld);
    mkdirSync(dirname(elsewhere));
    renameSync(join(sandbox.project, '.qoq'), elsewhere);
    symlinkSync(elsewhere, join(sandbox.project, '.qoq'));

    expect(prepare('bug').status).toBe(2);
    expect(post(preview).status).toBe(2);
    expect(
      readdirSync(join(elsewhere, 'learn')).filter((name) => name.endsWith('.json'))
    ).toHaveLength(1);
    expect(calls()).toStrictEqual([]);
  });

  it('works in a project reached through a symlink', () => {
    const linked = join(sandbox.root, 'linked');
    symlinkSync(sandbox.project, linked);
    const preview = run(['prepare', '--kind', 'bug', ...BUG_FLAGS, '--project', linked]);

    expect(post(preview).stdout).toMatch(/^created /);
  });

  it("refuses a draft moved into another project's folder", () => {
    const preview = prepare('bug');
    const other = join(sandbox.root, 'other', '.qoq', 'learn');
    mkdirSync(other, { recursive: true });
    const moved = join(other, 'moved.json');
    writeFileSync(moved, readFileSync(draftOf(preview), 'utf8'));

    expect(run(['post', moved]).status).toBe(2);
    expect(calls()).toStrictEqual([]);
    expect(existsSync(moved)).toBe(true);
    expect(post(preview).status).toBe(0);
  });
});

// Runs the script on a made-up platform and kernel release.
const onKernel = (platform: string, release: string): string => {
  const preload = `import os from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
os.release = () => '${release}';
syncBuiltinESMExports();
Object.defineProperty(process, 'platform', { value: '${platform}' });`;

  return `--import=data:text/javascript,${encodeURIComponent(preload)}`;
};

const fakeNpm = (script: string): void => {
  writeFileSync(join(sandbox.bin, 'npm'), `#!${process.execPath}\n${script}\n`, { mode: 0o755 });
};

const sectionOf = (output: string, label: string): string | undefined =>
  new RegExp(`^### ${label}\\n\\n(.+)$`, 'm').exec(output)?.[1];

describe('learn bug report defaults', () => {
  it.each([
    ['linux', '5.15.153.1-microsoft-standard-WSL2', 'WSL'],
    ['linux', '4.4.0-19041-Microsoft', 'WSL'],
    ['linux', '6.8.0-48-generic', 'Linux'],
    ['darwin', '23.0.0', 'macOS'],
    ['win32', '10.0.22631', 'Windows'],
    ['freebsd', '14.0-microsoft', 'Other'],
  ])('names the system on %s %s as %s', (platform, release, expected) => {
    const result = prepare('bug', {}, { env: { NODE_OPTIONS: onKernel(platform, release) } });

    expect(sectionOf(result.stdout, 'Operating system')).toBe(expected);
  });

  it('names Node.js and the npm that answers', () => {
    fakeNpm("process.stdout.write('99.1.2\\n');");

    expect(sectionOf(prepare('bug').stdout, 'Node.js and npm versions')).toBe(
      `Node.js ${process.version}, npm 99.1.2`
    );
  });

  it.each<[string, () => void]>([
    ['fails', () => fakeNpm("process.stdout.write('99.1.2\\n');\nprocess.exit(1);")],
    ['is missing', () => rmSync(join(sandbox.bin, 'npm'), { force: true })],
  ])('names Node.js alone when npm %s', (_, arrange) => {
    arrange();

    const result = prepare('bug', {}, { env: { PATH: sandbox.bin } });

    expect(sectionOf(result.stdout, 'Node.js and npm versions')).toBe(`Node.js ${process.version}`);
  });
});

describe('learn tool lookup', () => {
  // A binary committed in the checkout must not be found from where they run.
  it('runs gh and npm from the home directory, not the project', () => {
    const seen = join(sandbox.root, 'npm.cwd');
    fakeNpm(`require('node:fs').writeFileSync('${seen}', process.cwd());`);

    post(prepare('bug'));

    expect(readFileSync(seen, 'utf8')).toBe(realpathSync(sandbox.home));
    expect(new Set(calls().map(({ cwd }) => cwd))).toStrictEqual(
      new Set([realpathSync(sandbox.home)])
    );
  });
});

const realGit = (): void => {
  const path = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();

  symlinkSync(path, join(sandbox.bin, 'git'));
};

const git = (...args: string[]): void => {
  expect(spawnSync('git', ['-C', sandbox.project, ...args]).status).toBe(0);
};

const fakeGit = (script: string): void => {
  writeFileSync(join(sandbox.bin, 'git'), `#!${process.execPath}\n${script}\n`, { mode: 0o755 });
};

describe('learn committed drafts', () => {
  it('refuses a draft whose project is not an absolute path', () => {
    const preview = prepare('bug');
    edit(draftOf(preview), (draft) => {
      draft.project = '.';
    });

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it('refuses a draft git tracks, and posts the untracked one beside it', () => {
    realGit();
    git('init', '--quiet');
    const committed = prepare('bug');
    const own = prepare('bug');
    git('add', '--force', draftOf(committed));

    expect(post(committed).status).toBe(2);
    expect(calls()).toStrictEqual([]);
    expect(post(own).stdout).toMatch(/^created /);
  });

  it('posts from a project that is no git repository', () => {
    realGit();

    expect(post(prepare('bug')).stdout).toMatch(/^created /);
  });

  it('refuses a draft when git cannot say whether it is tracked', () => {
    const preview = prepare('bug');
    fakeGit("process.stderr.write('fatal: detected dubious ownership');\nprocess.exit(128);");

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  // The folder holds committed files, which could pose as a repository of their own.
  it('never takes a repository layout committed in the drafts folder at its word', () => {
    realGit();
    git('init', '--quiet');
    const preview = prepare('bug');
    git('add', '--force', draftOf(preview));
    expect(spawnSync('git', ['init', '--quiet', '--bare', draftsDir()]).status).toBe(0);

    expect(post(preview).status).toBe(2);
    expect(calls()).toStrictEqual([]);
  });

  it('asks git from the home directory, not the project', () => {
    const seen = join(sandbox.root, 'git.cwd');
    const preview = prepare('bug');
    fakeGit(`require('node:fs').writeFileSync('${seen}', process.cwd());\nprocess.exit(1);`);

    expect(post(preview).status).toBe(0);
    expect(readFileSync(seen, 'utf8')).toBe(realpathSync(sandbox.home));
  });
});

describe('learn gh host', () => {
  const elsewhere: TRunOptions = { env: { GH_HOST: 'ghe.example.com' } };

  it('sends every call to github.com, and asks only about that login', () => {
    post(prepare('bug'), elsewhere);
    post(duplicate('bug', ['--comment', 'again']), elsewhere);
    run(['search', '--query', 'fence', '--project', sandbox.project], elsewhere);
    run(['star'], elsewhere);

    expect(calls().map(({ argv }) => argv.slice(0, 2).join(' '))).toStrictEqual([
      'auth status',
      'issue create',
      'auth status',
      'api -X',
      'issue comment',
      'auth status',
      'issue list',
      'auth status',
      'api -X',
    ]);
    expect(new Set(calls().map(({ host }) => host))).toStrictEqual(new Set(['github.com']));
    expect(calls().find(({ argv }) => argv[0] === 'auth')?.argv).toStrictEqual([
      'auth',
      'status',
      '--hostname',
      'github.com',
    ]);
  });
});

describe('learn consent at post', () => {
  // Posted from another directory, so only the draft can name the project.
  it.each(['retro', 'unstable'] as const)(
    'drops a %s draft when learning was turned off since',
    (kind) => {
      const preview = prepare(kind);
      writeFileSync(
        join(sandbox.project, 'qoq.config.js'),
        'export default { learning: false };\n'
      );

      const result = post(preview, { cwd: sandbox.root });

      expect(result.status).toBe(0);
      expect(result.stdout).toBe('declined\n');
      expect(calls()).toStrictEqual([]);
      expect(existsSync(draftOf(preview))).toBe(false);
    }
  );

  it('posts a feature request whatever learning and the filter say', () => {
    writeFileSync(join(sandbox.project, 'qoq.config.js'), 'export default { learning: false };\n');
    const preview = prepare('feature', { problem: 'the `retry` flag in src/api' });

    expect(preview.status).toBe(0);
    expect(post(preview).stdout).toMatch(/^created /);
  });
});
