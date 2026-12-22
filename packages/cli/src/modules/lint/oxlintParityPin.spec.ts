import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { EModulesEslint, EModulesOxlint, OXLINT_VERSION } from './types.ts';

// The presets that add rules; the other ones only merge these.
const PARITY_DIRS = [
  'oxlint-js',
  'oxlint-ts',
  'oxlint-js-react',
  'oxlint-js-jest',
  'oxlint-js-vitest',
  'oxlint-js-jest-rtl',
  'oxlint-js-vitest-rtl',
];

const REPO_ROOT = resolve(import.meta.dirname, '../../../../..');

const PRESETS = Object.values(EModulesOxlint);

const readPackage = (dir: string) =>
  JSON.parse(readFileSync(resolve(REPO_ROOT, 'packages', dir, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };

describe('oxlint version pin & parity links', () => {
  it('offers the same presets as ESLint', () => {
    expect(PRESETS.map((name) => name.replace('qoq-oxlint-', ''))).toStrictEqual(
      Object.values(EModulesEslint).map((name) => name.replace('qoq-eslint-v9-', ''))
    );
  });

  it('keeps both copies of the Testing Library rules equal', async () => {
    const jest = (await import('@ladamczyk/qoq-oxlint-js-jest-rtl')) as { rules: unknown };
    const vitest = (await import('@ladamczyk/qoq-oxlint-js-vitest-rtl')) as { rules: unknown };

    expect(jest.rules).toStrictEqual(vitest.rules);
  });

  it('installs oxlint at the analyzed version through the JS base', () => {
    expect(readPackage('oxlint-js').dependencies?.oxlint).toBe(OXLINT_VERSION);
  });

  it.each(PRESETS.filter((template) => template !== EModulesOxlint.OXLINT_JS))(
    'takes oxlint as a peer in %s, which gets it from the JS base',
    (template) => {
      const { dependencies, peerDependencies } = readPackage(template.replace('qoq-', ''));

      expect(dependencies).toHaveProperty(['@ladamczyk/qoq-oxlint-js']);
      expect(peerDependencies?.oxlint).toBe(`^${OXLINT_VERSION}`);
    }
  );

  it('keeps OXLINT_VERSION aligned with every parity.json and README', () => {
    const releaseUrl = `https://github.com/oxc-project/oxc/releases/tag/oxlint_v${OXLINT_VERSION}`;

    for (const dir of PARITY_DIRS) {
      const pkgDir = resolve(REPO_ROOT, 'packages', dir);
      const parity = JSON.parse(readFileSync(resolve(pkgDir, 'parity.json'), 'utf8')) as {
        analyzedOxlintVersion: string;
        releaseUrl: string;
        eslintEquivalents: Array<{ name: string; path: string }>;
      };
      const readme = readFileSync(resolve(pkgDir, 'README.md'), 'utf8');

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
