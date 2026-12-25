import { createRequire } from 'module';

import stylelint from 'stylelint';
import { describe, it, expect } from 'vitest';

import { baseConfig } from './index';

describe('baseConfig', () => {
  it('can lint simple CSS', async () => {
    await expect(
      stylelint.lint({
        code: 'a { color: pink; }',
        config: baseConfig,
        formatter: 'verbose',
      })
    ).resolves.toBeDefined();
  });

  it('reports a property declared out of order', async () => {
    const { results } = await stylelint.lint({
      code: 'a {\n  color: red;\n  display: block;\n}\n',
      config: baseConfig,
    });

    expect(results[0]?.warnings.map(({ rule }) => rule)).toStrictEqual(['order/properties-order']);
  });

  it('accepts code without blank lines', async () => {
    const { results } = await stylelint.lint({
      code: '.a {\n  $gap: 1px;\n  margin: $gap;\n  // note\n  color: red;\n}\n.b {\n  color: red;\n}\n',
      config: baseConfig,
    });

    expect(results[0]?.warnings).toStrictEqual([]);
  });

  // The CJS build inlines an ESM-only dependency.
  it('loads through require()', () => {
    expect(createRequire(__filename)('@ladamczyk/qoq-stylelint-scss').baseConfig.extends).toContain(
      'stylelint-config-clean-order'
    );
  });
});
