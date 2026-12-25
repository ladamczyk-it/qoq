import { defineConfig } from 'vitest/config';

// Shared by the per-package project configs. `projects` is deliberately *not*
// here: since Vitest 5 a project config that declares `projects` yields nested
// projects, and the glob would resolve against the package directory.
export const commonConfig = {
  test: {
    reporters: [
      'default',
      ['@ladamczyk/vitest-stderr-digest', { outputFile: 'coverage/stderr-digest.json' }],
    ],
    coverage: {
      include: [
        '**/src/**',
        'scripts/**/*.{js,mjs}',
        'website/scripts/**/*.{js,mjs}',
        'skills/*/scripts/**/*.{js,mjs}',
      ],
      exclude: [
        '**/evals/**',
        '**/__tests__/**',
        '**/lib/**',
        '**/*.test.[jt]s',
        '**/*.mock-*.mjs',
        '**/types.ts',
        '**/*.d.ts',
        '**/*.css',
        '**/bin.{ts,js}',
      ],
    },
  },
};

export default defineConfig({
  test: {
    ...commonConfig.test,
    projects: [
      'packages/*',
      {
        test: {
          name: 'site',
          include: ['tests/site/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'skill',
          include: ['tests/skills/**/*.test.ts'],
        },
      },
    ],
  },
});
