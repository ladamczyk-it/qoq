import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (filePath: string): string =>
  readFileSync(fileURLToPath(new URL(`../../${filePath}`, import.meta.url)), 'utf8');
const STAMP = /verified against \*\*`[^`]*` v[0-9.]*/g;
const COLOUR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/;
const COLOUR_LITERAL_ALLOWED = ['website/src/components/QoqAnimation/styles.module.css'];

const sortObjectKeys = (record: Record<string, string>) =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b, 'en')));

const readPromptContext = (lines: string[], at: number): string[] => {
  const above: string[] = [];
  for (let i = at - 1; i >= 0 && (lines[i] ?? '').trimStart().startsWith('//'); i--) {
    above.push(lines[i] ?? '');
  }
  const promptLine = lines[at] ?? '';
  const beside = promptLine.includes('//') ? promptLine.slice(promptLine.indexOf('//')) : '';
  return [...above, beside];
};

const isCheckedCssModule = (path: string): boolean =>
  path.endsWith('.module.css') && !COLOUR_LITERAL_ALLOWED.includes(path);

describe('website', () => {
  it('the docs index carries exactly one stamp', () => {
    expect(read('website/docs/index.mdx').match(STAMP)).toHaveLength(1);
  });

  it('website/package.json is written the way mergePackageJson writes it', () => {
    const raw = read('website/package.json');
    const pkg = JSON.parse(raw) as Record<string, Record<string, string>>;
    for (const block of ['dependencies', 'devDependencies'] as const) {
      pkg[block] = sortObjectKeys(pkg[block] as Record<string, string>);
    }

    expect(`${JSON.stringify(pkg, null, 2)}\n`).toBe(raw);
    expect(pkg.name).toBe('qoq-website');
    expect(pkg.dependencies?.['@docusaurus/theme-common']).toBe(
      pkg.dependencies?.['@docusaurus/core']
    );
    expect(pkg.dependencies?.['@docusaurus/theme-mermaid']).toBe(
      pkg.dependencies?.['@docusaurus/core']
    );
  });

  it('the website depends on no @xyflow/react', () => {
    const pkg = JSON.parse(read('website/package.json')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const lock = JSON.parse(read('website/package-lock.json')) as {
      packages: Record<string, unknown>;
    };

    expect(pkg.dependencies['@xyflow/react']).toBeUndefined();
    expect(pkg.devDependencies['@xyflow/react']).toBeUndefined();
    expect(
      Object.keys(lock.packages).filter((key) => key.endsWith('node_modules/@xyflow/react'))
    ).toStrictEqual([]);
  });

  it('the root description is the README bold opener', () => {
    const match = /^\*\*(A streamlined suite.*)\*\*$/m.exec(read('README.md'));
    const opener = match?.[1];

    expect(JSON.parse(read('package.json')).description).toBe(opener);
  });

  it('.gitignore ends on the un-ignore of website/.npmrc and ignores the config-inspector report', () => {
    const lines = read('.gitignore')
      .split('\n')
      .filter((line) => line.trim() !== '');

    expect(lines.at(-1)).toBe('!website/.npmrc');
    expect(lines).toContain('website/static/config-inspector');
  });

  it('CLAUDE.md holds one docs-site block whose release bullet names master', () => {
    const claude = read('CLAUDE.md');

    expect(claude.match(/<!-- docs-site -->/g)).toHaveLength(1);
    expect(claude.match(/<!-- \/docs-site -->/g)).toHaveLength(1);
    const block = claude.slice(
      claude.indexOf('<!-- docs-site -->'),
      claude.indexOf('<!-- /docs-site -->')
    );
    expect(block).toMatch(/Every release tag pushes[^\n]*to `master`/);
  });

  it('CLAUDE.md ties the marketing flows to the skills in the diagrams section', () => {
    const claude = read('CLAUDE.md');
    const section = claude.slice(
      claude.indexOf('## The `qoq` skill and its diagrams'),
      claude.indexOf('<!-- docs-site -->')
    );

    expect(section).toMatch(/`website\/src\/flows\/[^\n]*same commit/);
  });

  it('qoq.config.js lints the website through qoq.website.js and knips its workspace', () => {
    const config = read('qoq.config.js');

    expect(config).toMatch(/import \{ websiteEslint \} from '\.\/qoq\.website\.js'/);
    expect(config).toMatch(/\.\.\.websiteEslint/);
    expect(config).toMatch(
      /ignoreDependencies: \['@internal\/docusaurus-theme-docusaurus-theme'\]/
    );
  });

  it('qoq.website.js has one lint block that also covers the e2e specs and the playwright config', async () => {
    const { websiteEslint } = await import('../../qoq.website.js');

    expect(websiteEslint).toHaveLength(1);
    expect(websiteEslint[0]?.files).toContain('website/e2e/**/*.ts');
    expect(websiteEslint[0]?.files).toContain('website/playwright.config.ts');
  });

  it('ConfigInspector has no temporary knip ignores and exports no IInspectorVariant', () => {
    const config = read('qoq.config.js');

    expect(config).not.toMatch(/website\/src\/components\/ConfigInspector/);
    expect(config).not.toMatch(/@docusaurus\/theme-common/);
    expect(read('website/src/components/ConfigInspector/variants.ts')).not.toMatch(
      /export (interface|type) IInspectorVariant/
    );
  });

  it('.templateignore lists the template FILES, package.json, qoq.website.js, .woodpecker/deploy.yml, and oxfmt.config.ts, one per line', () => {
    expect(read('.templateignore')).toBe(
      `${[
        'tsconfig.json',
        'commitlint.config.js',
        'eslint.config.js',
        '.prettierrc',
        '.prettierignore',
        '.npmrc.dist',
        '.nvmrc',
        '.husky/pre-push',
        '.husky/commit-msg',
        'vitest.config.js',
        'rolldown.config.js',
        'package.json',
        'qoq.website.js',
        '.woodpecker/deploy.yml',
        'oxfmt.config.ts',
      ].join('\n')}\n`
    );
  });

  it('a comment beside or directly above const PROMPT names styles.module.css', () => {
    const lines = read('website/src/components/QoqAnimation/index.tsx').split('\n');
    const at = lines.findIndex((line) => line.startsWith('const PROMPT ='));

    expect(readPromptContext(lines, at).join('\n')).toMatch(/styles\.module\.css/);
  });

  it('the colour-literal pattern passes color-mix and fails oklch', () => {
    expect('color-mix(in srgb, var(--x) 15%, transparent)').not.toMatch(COLOUR_LITERAL);
    expect('oklch(0.5 0.1 200)').toMatch(COLOUR_LITERAL);
  });

  it('no website module.css outside the allow-list contains a colour literal', () => {
    const root = fileURLToPath(new URL('../../website/src', import.meta.url));
    const offenders = readdirSync(root, { recursive: true })
      .map((file) => `website/src/${String(file)}`)
      .filter(isCheckedCssModule)
      .filter((path) => COLOUR_LITERAL.test(read(path)));

    expect(offenders).toStrictEqual([]);
  });
});
