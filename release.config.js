import dotenv from 'dotenv';

dotenv.config({ path: ['./.env.local'] });

export default {
  branches: ['master'],
  plugins: [
    [
      '@semantic-release/commit-analyzer',
      {
        preset: 'conventionalcommits',
      },
    ],
    '@semantic-release/release-notes-generator',
    ['semantic-release-lerna', { latch: 'patch' }],
    '@semantic-release/changelog',
    // The plugin manifest carries the same version as the lib; the script writes it.
    // Never edit .claude-plugin/marketplace.json's metadata.version by hand.
    // The skill's bundled issue templates are regenerated from .github the same way.
    [
      '@semantic-release/exec',
      {
        prepareCmd:
          'npm run sync:plugin-version -- ${nextRelease.version} && npm run sync:issue-templates',
      },
    ],
    [
      '@semantic-release/git',
      {
        // No [skip ci] (the plugin default): the tag must reach Woodpecker to trigger cv's docs sync.
        message: 'chore(release): ${nextRelease.version}\n\n${nextRelease.notes}',
        assets: [
          '.claude-plugin/marketplace.json',
          'CHANGELOG.md',
          'lerna.json',
          'package.json',
          'package-lock.json',
          'skills/qoq/assets/issue-templates/*.yml',
          'packages/*/package.json',
        ],
      },
    ],
    '@semantic-release/github',
  ],
  ci: false,
};
