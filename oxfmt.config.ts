import config from '@ladamczyk/qoq-oxfmt';

export default {
  ...config,
  ignorePatterns: [
    ...(config.ignorePatterns ?? []),
    'lerna.json',
    '**/index.json',
    'CHANGELOG.md',
    '.claude',
    '.claude-plugin/types',
    'evals/fixtures/repo/src/lint/slugify.ts',
    // Vendored from the ipc project, in its formatting so upstream changes still merge.
    'skills/qoq/scripts/agy-bridge.mjs',
  ],
};
