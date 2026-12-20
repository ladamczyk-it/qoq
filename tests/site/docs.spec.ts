import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const DOCS = fileURLToPath(new URL('../../website/docs', import.meta.url));
const PACKAGES = fileURLToPath(new URL('../../packages', import.meta.url));
const VARIANTS_TS = fileURLToPath(
  new URL('../../website/src/components/ConfigInspector/variants.ts', import.meta.url)
);
// The committed stamp's version: the guard never compares it to package.json.
const VERSION =
  /verified against \*\*`@ladamczyk\/qoq` v([\d.]+)\*\*/.exec(
    readFileSync(join(DOCS, 'index.mdx'), 'utf8')
  )?.[1] ?? '';
const PRESETS = ['js', 'js-react', 'js-jest', 'js-jest-rtl', 'js-vitest', 'js-vitest-rtl'].flatMap(
  (stack) => [stack, stack.replace('js', 'ts')]
);
const OXLINT_PRESETS = ['js', 'ts', 'react', 'jest', 'vitest', 'rtl'];
const SKILL_PAGES =
  'index fix refactor bump plan replan execute test compress document mermaid sheriff review feedback'.split(
    ' '
  );
const ALLOWED = new Set([
  'index.mdx',
  'installation.md',
  'configuration.md',
  'packages.md',
  'migration.md',
  'skills/_category_.json',
  'skills/qoq-fullstack.md',
  'skills/qoq/_category_.json',
  ...SKILL_PAGES.map((page) => `skills/qoq/${page}.md`),
  'presets/_category_.json',
  ...PRESETS.map((preset) => `presets/eslint-v9-${preset}.mdx`),
  'oxlint-presets/_category_.json',
  ...OXLINT_PRESETS.map((preset) => `oxlint-presets/oxlint-${preset}.md`),
]);

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );

const checkFrontMatterLine = (at: string, line: string, found: string[]): void => {
  if (/mdx/i.test(line)) {
    found.push(`${at} front matter names mdx`);
  }
  if (line.includes('\\')) {
    found.push(`${at} front matter holds a backslash`);
  }
  if (line.startsWith('slug:')) {
    found.push(`${at} front matter has a slug`);
  }
};

const checkBodyLine = (at: string, line: string, found: string[]): void => {
  if (/^(import|export) /.test(line)) {
    found.push(`${at} line starts with import or export`);
  }
  if (/<[A-Z]/.test(line.replace(/`[^`]*`/g, ''))) {
    found.push(`${at} JSX component tag outside a fence`);
  }
};

const checkMdxLinks = (at: string, line: string, found: string[]): void => {
  for (const [, target] of line.matchAll(/\]\(([^)\s#]*\.mdx)(?:#[^)]*)?\)/g)) {
    if (target && !/(^|\/)index\.mdx$|presets\/[^/]+\.mdx$/.test(target)) {
      found.push(`${at} links to ${target}`);
    }
  }
};

const checkMd = (file: string, lines: string[], found: string[]): void => {
  if (lines[0] !== '---') {
    found.push(`${file}:1 first line is not exactly ---`);
  }
  const end = lines.findIndex((line, i) => i > 0 && line.startsWith('---'));
  if (end === -1) {
    found.push(`${file}:1 front matter is never closed`);
  }
  let fenced = false;
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (i > 0 && i < end) {
      checkFrontMatterLine(at, line, found);
    }
    if (line.startsWith('```')) {
      fenced = !fenced;
    } else if (!fenced) {
      checkBodyLine(at, line, found);
    }
    checkMdxLinks(at, line, found);
  });
};

const checkIndex = (file: string, lines: string[], found: string[]): void => {
  const stamps = lines.flatMap((line, i) => (line.includes('verified against **') ? [i] : []));
  if (stamps.length !== 1) {
    found.push(`${file}:1 holds ${stamps.length} stamps, not 1`);
  }
  for (const i of stamps) {
    const versions = (lines[i] ?? '').match(/v\d+\./g) ?? [];
    if (versions.length > 1) {
      found.push(`${file}:${i + 1} stamp line names ${versions.length} versions`);
    }
  }
};

const checkVariant = (file: string, lines: string[], found: string[]): void => {
  const expected = `variant="${file.replace(/^presets\/|\.mdx$/g, '')}"`;
  const used = lines.flatMap((line, i) => (line.includes('variant=') ? [i] : []));
  if (used.length !== 1) {
    found.push(`${file}:1 holds ${used.length} variant=, not 1`);
  }
  for (const i of used) {
    if (!(lines[i] ?? '').includes(expected)) {
      found.push(`${file}:${i + 1} variant is not ${expected}`);
    }
  }
};

// Returns one "file:line message" string per violation.
const violations = (root: string): string[] => {
  const found: string[] = [];
  const present = new Set<string>();
  for (const filePath of walk(root)) {
    const file = relative(root, filePath);
    present.add(file);
    if (!ALLOWED.has(file)) {
      found.push(`${file}:1 is outside the allowed layout`);
    }
    const lines = readFileSync(filePath, 'utf8').split('\n');
    if (file.endsWith('.md')) {
      checkMd(file, lines, found);
    }
    if (file === 'index.mdx') {
      checkIndex(file, lines, found);
    }
    if (/^presets\/eslint-v9-.*\.mdx$/.test(file)) {
      checkVariant(file, lines, found);
    }
  }
  for (const file of ALLOWED) {
    if (!present.has(file)) {
      found.push(`${file}:1 is missing`);
    }
  }
  return found;
};

// Returns one message per suffix that is not in all three lists.
const suffixDrift = (lists: Record<string, string[]>): string[] => {
  const all = new Set(Object.values(lists).flat());
  return [...all].flatMap((suffix) =>
    Object.entries(lists)
      .filter(([, list]) => !list.includes(suffix))
      .map(([name]) => `${suffix} is missing from ${name}`)
  );
};

const withDocs = (mutate: (dir: string) => void): string[] => {
  const dir = mkdtempSync(join(tmpdir(), 'docs-guard-'));
  try {
    cpSync(DOCS, dir, { recursive: true });
    mutate(dir);
    return violations(dir);
  } finally {
    rmSync(dir, { recursive: true });
  }
};

const page = (body: string, front = 'title: X'): string => `---\n${front}\n---\n\n${body}\n`;
const add =
  (name: string, content: string) =>
  (dir: string): void => {
    writeFileSync(join(dir, name), content);
  };

const cases: [string, (dir: string) => void][] = [
  ['an import', add('installation.md', page("import x from 'y';"))],
  ['mdx in front matter', add('installation.md', page('x', 'title: X\nmdx: true'))],
  ['a slug', add('installation.md', page('x', 'title: X\nslug: /x'))],
  ['a JSX tag outside a fence', add('installation.md', page('<Tabs>'))],
  ['a link to a .mdx page', add('installation.md', page('[a](./a.mdx)'))],
  [
    'two stamps',
    (dir: string): void => {
      const filePath = join(dir, 'index.mdx');
      const text = readFileSync(filePath, 'utf8');
      writeFileSync(filePath, `${text}\n> verified against **\`@ladamczyk/qoq\` v${VERSION}**\n`);
    },
  ],
  [
    'another version on the stamp line',
    (dir: string): void => {
      const filePath = join(dir, 'index.mdx');
      writeFileSync(
        filePath,
        readFileSync(filePath, 'utf8').replace(
          `v${VERSION}**.`,
          `v${VERSION}**, so **v7.2.0** too.`
        )
      );
    },
  ],
  [
    'a missing file',
    (dir: string): void => {
      rmSync(join(dir, 'installation.md'));
    },
  ],
  ['front matter that never closes', add('installation.md', '---\ntitle: X\n\nbody\n')],
  ['a stray file', add('foo.json', '{}')],
];

const treeSuffixes = () => {
  const variantsBody =
    /VARIANT_SUFFIXES = \[([^\]]*)\]/.exec(readFileSync(VARIANTS_TS, 'utf8'))?.[1] ?? '';
  return {
    PRESETS,
    packages: readdirSync(PACKAGES)
      .filter((name) => name.startsWith('eslint-v9-'))
      .map((name) => name.replace('eslint-v9-', '')),
    'variants.ts': [...variantsBody.matchAll(/'([^']+)'/g)].map(([, suffix]) => suffix ?? ''),
  };
};

describe('website docs guard', () => {
  it('the committed docs tree has no violations', () => {
    expect(violations(DOCS)).toStrictEqual([]);
  });

  it.each(cases)('the guard names the file when the docs get %s', (_name, mutate) => {
    const found = withDocs(mutate);

    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^(installation\.md|index\.mdx|foo\.json):\d+ /);
  });

  it('a stamp at any version passes', () => {
    const found = withDocs((dir) => {
      const filePath = join(dir, 'index.mdx');
      writeFileSync(filePath, readFileSync(filePath, 'utf8').replace(`v${VERSION}**`, 'v9.9.9**'));
    });

    expect(found).toStrictEqual([]);
  });

  it('placeholders inside inline code pass', () => {
    const body = 'Use `m<N>` or `/qoq review <PR link>` here.';

    expect(withDocs(add('installation.md', page(body)))).toStrictEqual([]);
  });

  it('a bare JSX tag on a line with inline code still fails', () => {
    const found = withDocs(add('installation.md', page('<Tabs> and `code`')));

    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^installation\.md:\d+ /);
  });

  it('a JSX tag inside a fenced block passes', () => {
    expect(withDocs(add('installation.md', page('```jsx\n<Tabs>\n```')))).toStrictEqual([]);
  });

  it('the guard names the page when a preset page embeds another variant', () => {
    const found = withDocs((dir) => {
      const filePath = join(dir, 'presets/eslint-v9-ts.mdx');
      writeFileSync(
        filePath,
        readFileSync(filePath, 'utf8').replace('variant="eslint-v9-ts"', 'variant="eslint-v9-js"')
      );
    });

    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^presets\/eslint-v9-ts\.mdx:\d+ /);
  });

  it('PRESETS, the eslint-v9 packages and variants.ts list the same suffixes', () => {
    const lists = treeSuffixes();

    expect(lists['variants.ts']).toHaveLength(12);
    expect(suffixDrift(lists)).toStrictEqual([]);
  });

  it('suffix drift names the list that lacks the suffix', () => {
    const lists = treeSuffixes();

    expect(suffixDrift({ ...lists, packages: lists.packages.slice(1) })).toStrictEqual([
      `${lists.packages[0]} is missing from packages`,
    ]);
  });
});
