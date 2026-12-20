import { getNoRestrictedImportsPaths } from '@ladamczyk/qoq-eslint-v9-js';

import { websiteEslint } from './qoq.website.js';

const rules = {
  'no-restricted-imports': [
    1,
    {
      paths: getNoRestrictedImportsPaths(),
    },
  ],
};

export default {
  stats: true,
  learning: true,
  periodic: {
    tools: ['outdated', 'check-engine'],
  },
  format: {
    sources: ['.'],
  },
  // The React template widens the derived format list to js/jsx/tsx; keep jscpd on the TypeScript it has always scanned.
  jscpd: {
    format: ['typescript'],
  },
  knip: {
    // The worker thread's own entry: it is loaded by path, never imported.
    entry: ['./src/index.{js,ts}', './src/tool-worker.ts'],
    project: './src/**/*.{js,ts}',
    ignore: [
      '**/bin.ts',
      '**/rolldown.config.js',
      'packages/cli/src/types.ts',
      'configs/eslint-v9/rolldown.config.js',
      // Spawned as a subprocess by scripts/config-diff.js (by path string, and copied into a
      // temporary worktree to run there), so nothing imports it and knip can't see the use.
      'scripts/config-diff.resolver.mjs',
      // Eval fixtures: code an agent reads, never code anything imports.
      'evals/fixtures/**',
      // The plugin's hooks module: Claude Code loads it through hooks/hooks.json and
      // provides 'claude-code' itself, so nothing here imports it or installs that.
      'hooks/**',
      'qoq.website.js',
    ],
    workspaces: {
      website: { ignoreDependencies: ['@internal/docusaurus-theme-docusaurus-theme'] },
    },
    ignoreDependencies: [
      // build specific
      'rolldown',
      'dotenv',
      // this is subpackage specific
      'postcss',
      'pkg-types',
      '@eslint/compat',
      'jscpd',
      'prettier-plugin-sort-json',
      'browserslist',
      'stylelint-*',
      'eslint-plugin-import-x',
      'eslint-plugin-sonarjs',
      'eslint-plugin-compat',
      'eslint-plugin-testing-library',
      'oxlint',
      '@typescript-eslint/utils',
    ],
  },
  lint: {
    configs: [
      {
        template: 'qoq-eslint-v9-js',
        files: ['skills/**/*.{js,cjs,mjs}'],
        // A byte copy of the ipc project's bridge.mjs, kept identical so it can be re-synced.
        ignores: ['skills/qoq/scripts/agy-bridge.mjs'],
      },
      {
        template: 'qoq-eslint-v9-ts',
        files: ['packages/**/src/**/*.ts'],
        ignores: ['**/*.spec.ts'],
        rules: {
          ...rules,
          'no-restricted-syntax': [
            1,
            ...['stdout', 'stdin', 'stderr']
              .flatMap((stream) => [
                `AssignmentExpression[left.type='MemberExpression'][left.object.name='${stream}']`,
                `AssignmentExpression[left.type='MemberExpression'][left.object.property.name='${stream}']`,
              ])
              .map((selector) => ({
                selector,
                message:
                  'Leave the stream as you found it: do not assign to a member of stdout, stdin or stderr.',
              })),
          ],
        },
      },
      {
        template: 'qoq-eslint-v9-js',
        files: ['packages/**/src/**/*.js'],
        ignores: ['**/*.spec.js'],
        rules,
      },
      {
        template: 'qoq-eslint-v9-ts',
        files: ['tests/**/*.ts'],
        ignores: ['**/*.spec.ts'],
        rules,
      },
      {
        template: 'qoq-eslint-v9-js-vitest',
        files: ['packages/**/src/**/*.spec.js'],
        ignores: [],
        rules,
      },
      {
        template: 'qoq-eslint-v9-ts-vitest',
        files: ['packages/**/src/**/*.spec.ts', 'tests/**/*.spec.ts'],
        ignores: [],
        rules,
      },
      ...websiteEslint,
    ],
  },
  skillslint: {
    path: './skills',
  },
  justifyDisable: {
    severity: 'error',
  },
  structurelint: {
    structureRoot: 'packages',
    rules: {
      any_file: { name: '*' },
      any_folder: { name: '*', children: [{ ruleId: 'any_file' }, { ruleId: 'any_folder' }] },
    },
    structure: [
      {
        name: '{kebab-case}',
        children: [
          {
            name: 'src',
            required: true,
            children: [{ ruleId: 'any_file' }, { ruleId: 'any_folder' }],
          },
          { name: 'AGENTS.md', required: true },
          { name: 'CLAUDE.md', required: true },
          { name: 'LICENSE', required: true },
          { name: 'README.md', required: true },
          { name: 'package.json', required: true },
          { ruleId: 'any_file' },
          { ruleId: 'any_folder' },
        ],
      },
    ],
  },
  future: {
    unstable_skill_agy_sheriff: true,
    unstable_skill_agy_review: true,
    unstable_skill_agy_explore: true,
    unstable_skill_agy_architect: true,
  },
};
