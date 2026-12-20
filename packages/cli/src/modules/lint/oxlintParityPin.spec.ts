import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { OXLINT_VERSION } from './types.ts';

const OXLINT_DIRS = [
  'oxlint-js',
  'oxlint-ts',
  'oxlint-react',
  'oxlint-jest',
  'oxlint-vitest',
  'oxlint-rtl',
];

const REPO_ROOT = resolve(import.meta.dirname, '../../../../..');

describe('oxlint version pin & parity links', () => {
  it('keeps OXLINT_VERSION aligned with every qoq-oxlint-* package, parity.json, and README', () => {
    const releaseUrl = `https://github.com/oxc-project/oxc/releases/tag/oxlint_v${OXLINT_VERSION}`;

    for (const dir of OXLINT_DIRS) {
      const pkgDir = resolve(REPO_ROOT, 'packages', dir);
      const pkg = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8')) as {
        dependencies: Record<string, string>;
      };
      const parity = JSON.parse(readFileSync(resolve(pkgDir, 'parity.json'), 'utf8')) as {
        analyzedOxlintVersion: string;
        releaseUrl: string;
        eslintEquivalents: Array<{ name: string; path: string }>;
      };
      const readme = readFileSync(resolve(pkgDir, 'README.md'), 'utf8');

      expect(pkg.dependencies.oxlint).toBe(OXLINT_VERSION);
      expect(parity.analyzedOxlintVersion).toBe(OXLINT_VERSION);
      expect(parity.releaseUrl).toBe(releaseUrl);
      expect(parity.eslintEquivalents.length).toBeGreaterThan(0);
      expect(readme).toContain(releaseUrl);
      for (const eq of parity.eslintEquivalents) {
        expect(readme).toContain(eq.name);
        expect(readme).toContain(eq.path);
      }
    }
  });
});
