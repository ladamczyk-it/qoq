import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { configs as jsConfigs } from '@ladamczyk/qoq-eslint-v9-js';
import { configs as tsConfigs } from '@ladamczyk/qoq-eslint-v9-ts';
import { configs as tsReactConfigs } from '@ladamczyk/qoq-eslint-v9-ts-react';
import prettierPreset from '@ladamczyk/qoq-prettier/config';
import { ESLint } from 'eslint';
import { format, check } from 'prettier';
import stylelint from 'stylelint';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

const sourceDir = dirname(fileURLToPath(import.meta.url));
const repoDir = join(sourceDir, '..', '..', '..');
const oxfmtBin = join(
  dirname(createRequire(import.meta.url).resolve('oxfmt/package.json')),
  'bin',
  'oxfmt'
);

// Fixtures carry a `.txt` suffix so the repo's own gate never "fixes" the unformatted input.
const readFixture = (file) => readFileSync(join(sourceDir, '__fixtures__', `${file}.txt`), 'utf8');

const scripts = [
  { file: 'unformatted.js', configs: jsConfigs.base },
  { file: 'unformatted.ts', configs: tsConfigs.base },
  { file: 'component.tsx', configs: tsReactConfigs.base },
];
const styles = [
  { file: 'unformatted.css', preset: '@ladamczyk/qoq-stylelint-css' },
  { file: 'unformatted.scss', preset: '@ladamczyk/qoq-stylelint-scss' },
];
const files = [...scripts, ...styles].map(({ file }) => file);

// Not formatting: the plugin reads SCSS `@else` as the CSS `@else` of `css-when-else`.
const SCSS_ELSE_FALSE_POSITIVE = 'plugin/no-unsupported-browser-features';

const ruleIds = (findings) => [...new Set(findings.map((finding) => finding.split(' ')[1]))].sort();

const runOxfmt = (projectDir, ...args) =>
  execFileSync(process.execPath, [oxfmtBin, ...args], { cwd: projectDir, stdio: 'pipe' });

const engines = {
  Prettier: {
    format: async (projectDir) => {
      for (const file of files) {
        const path = join(projectDir, file);
        const source = readFileSync(path, 'utf8');

        writeFileSync(path, await format(source, { ...prettierPreset, filepath: path }));
      }
    },
    isFormatted: (projectDir, file) => {
      const path = join(projectDir, file);

      return check(readFileSync(path, 'utf8'), { ...prettierPreset, filepath: path });
    },
  },
  Oxfmt: {
    format: async (projectDir) => runOxfmt(projectDir, '--write', ...files),
    isFormatted: async (projectDir, file) => {
      try {
        runOxfmt(projectDir, '--check', file);

        return true;
      } catch (error) {
        // Exit 1 is "not formatted"; anything else is oxfmt failing to run.
        if (error.status === 1) {
          return false;
        }

        throw error;
      }
    },
  },
};

const createProject = () => {
  const projectDir = mkdtempSync(join(tmpdir(), 'qoq-linters-'));

  mkdirSync(join(projectDir, 'node_modules', '@ladamczyk'), { recursive: true });
  symlinkSync(
    join(sourceDir, '..'),
    join(projectDir, 'node_modules', '@ladamczyk', 'qoq-oxfmt'),
    'dir'
  );
  writeFileSync(join(projectDir, 'package.json'), '{ "type": "module" }');
  writeFileSync(
    join(projectDir, 'oxfmt.config.ts'),
    "import config from '@ladamczyk/qoq-oxfmt';\n\nexport default config;\n"
  );
  // No React types in the temp project: just enough JSX for the type-aware rules.
  writeFileSync(
    join(projectDir, 'jsx.d.ts'),
    'declare namespace JSX { interface Element { key?: string } interface IntrinsicElements { [name: string]: object } }\n'
  );
  writeFileSync(
    join(projectDir, 'tsconfig.json'),
    '{ "compilerOptions": { "strict": true, "jsx": "preserve", "module": "esnext", "target": "es2023" }, "include": ["*.ts", "*.tsx"] }'
  );
  files.forEach((file) => writeFileSync(join(projectDir, file), readFixture(file)));

  return projectDir;
};

const lintScripts = async (projectDir) => {
  const findings = [];

  for (const { file, configs } of scripts) {
    const eslint = new ESLint({
      cwd: projectDir,
      overrideConfigFile: true,
      overrideConfig: [
        ...configs,
        {
          files: ['**/*.{js,ts,tsx}'],
          languageOptions: { parserOptions: { tsconfigRootDir: projectDir } },
          // No React in the temp project, so `detect` has nothing to read.
          settings: { react: { version: '19.0' } },
        },
      ],
    });
    const [result] = await eslint.lintFiles([file]);

    findings.push(...result.messages.map(({ ruleId, line }) => `${file}:${line} ${ruleId}`));
  }

  return findings;
};

const lintStyles = async (projectDir, fix = false) => {
  const findings = [];

  for (const { file, preset } of styles) {
    const { results } = await stylelint.lint({
      files: join(projectDir, file),
      config: { extends: [preset] },
      configBasedir: repoDir,
      fix,
    });

    for (const { warnings, invalidOptionWarnings, parseErrors } of results) {
      findings.push(
        ...[...warnings, ...invalidOptionWarnings, ...parseErrors].map(
          ({ rule, line, text }) => `${file}:${line} ${rule ?? text}`
        )
      );
    }
  }

  return findings;
};

describe.each(Object.entries(engines))('%s output', (_, engine) => {
  let projectDir;

  beforeAll(async () => {
    vi.stubEnv('BROWSERSLIST', 'last 1 chrome version');
    projectDir = createProject();
    await engine.format(projectDir);
  }, 60_000);

  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(projectDir, { recursive: true, force: true });
  });

  test('differs from every unformatted fixture', () => {
    for (const file of files) {
      expect(readFileSync(join(projectDir, file), 'utf8'), file).not.toBe(readFixture(file));
    }
  });

  test('gets no formatting finding from ESLint', async () => {
    await expect(lintScripts(projectDir)).resolves.toStrictEqual([]);
  }, 60_000);

  test('gets no formatting finding from Stylelint', async () => {
    const findings = await lintStyles(projectDir);

    expect(ruleIds(findings), findings.join('\n')).toStrictEqual([SCSS_ELSE_FALSE_POSITIVE]);
  });

  test('is still clean after Stylelint --fix', async () => {
    const findings = await lintStyles(projectDir, true);

    expect(ruleIds(findings), findings.join('\n')).toStrictEqual([SCSS_ELSE_FALSE_POSITIVE]);

    for (const { file } of styles) {
      await expect(engine.isFormatted(projectDir, file), file).resolves.toBe(true);
    }
  });
});

// Shapes the fixtures lack: no blank line before a comment, nested rule or `//` comment.
const NO_BLANK_LINES = `.a {
  margin: 0;
  /* note */
  color: red;
  .b {
    color: red;
  }
}
/* note */
.c {
  color: red;
}
`;
const SCSS_NO_BLANK_LINES = `.d {
  $gap: 1px;
  margin: $gap;
  // note
  color: red;
}
`;

describe.each(styles)('$preset', ({ file, preset }) => {
  const lint = async (code) => {
    const { results } = await stylelint.lint({
      code,
      codeFilename: join(repoDir, file.replace('unformatted', 'inline')),
      config: { extends: [preset] },
      configBasedir: repoDir,
    });

    return results[0].warnings.map(({ rule }) => rule);
  };

  beforeAll(() => {
    vi.stubEnv('BROWSERSLIST', 'last 1 chrome version');
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  test('loads through require()', () => {
    expect(createRequire(import.meta.url)(preset).baseConfig.extends).toContain(
      'stylelint-config-clean-order'
    );
  });

  test('accepts code without blank lines', async () => {
    const extra = file.endsWith('.scss') ? SCSS_NO_BLANK_LINES : '';

    await expect(lint(NO_BLANK_LINES + extra)).resolves.toStrictEqual([]);
  });

  test('reports a property declared out of order', async () => {
    await expect(lint('a {\n  color: red;\n  display: block;\n}\n')).resolves.toStrictEqual([
      'order/properties-order',
    ]);
  });
});
