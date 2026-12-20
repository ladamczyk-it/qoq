import { propertyGroups } from 'stylelint-config-clean-order';

import type { Config } from 'stylelint';

// @todo the empty interface re-exports stylelint's Config under this package's own name
// eslint-disable-next-line @typescript-eslint/naming-convention, @typescript-eslint/no-empty-object-type
export interface StylelintConfig extends Config {}

export const bemRule = {
  'selector-class-pattern': [
    '^[a-z]([-]?[a-z0-9]+)*(__[a-z0-9]([-]?[a-z0-9]+)*)?(--[a-z0-9]([-]?[a-z0-9]+)*)?$',

    {
      /** This option will resolve nested selectors with & interpolation. - https://stylelint.io/user-guide/rules/selector-class-pattern/#resolvenestedselectors-true--false-default-false */
      resolveNestedSelectors: true,
      /** Custom message */
      message: (selectorValue: string): string => {
        return `Expected class selector "${selectorValue}" to match BEM CSS pattern https://en.bem.info/methodology/css. Selector validation tool: https://regexr.com/3apms`;
      },
    },
  ],
};

export const baseConfig: StylelintConfig = {
  extends: ['stylelint-config-standard', 'stylelint-config-clean-order'],
  plugins: [
    'stylelint-file-max-lines',
    'stylelint-high-performance-animation',
    'stylelint-no-unsupported-browser-features',
  ],
  rules: {
    // No missing-blank-line findings: neither Prettier nor oxfmt adds blank lines.
    'at-rule-empty-line-before': null,
    'comment-empty-line-before': null,
    'custom-property-empty-line-before': null,
    'declaration-empty-line-before': null,
    'rule-empty-line-before': null,
    // clean-order's groups without its `emptyLineBefore`, so only the order is checked.
    'order/properties-order': [
      propertyGroups.map((properties) => ({ properties })),
      { severity: 'warning', unspecified: 'bottomAlphabetical' },
    ],
    'plugin/file-max-lines': 600,
    'plugin/no-low-performance-animation-properties': true,
    'plugin/no-unsupported-browser-features': [
      true,
      {
        severity: 'warning',
      },
    ],
  },
};

/** Default export so stylelint can `extends` this package by name. @alias */
export default baseConfig;
