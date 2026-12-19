import { baseConfig as baseCssConfig, StylelintConfig } from '@ladamczyk/qoq-stylelint-css';

export const baseConfig: StylelintConfig = {
  ...baseCssConfig,
  extends: ['stylelint-config-standard-scss', 'stylelint-config-clean-order'],
  rules: {
    ...baseCssConfig.rules,
    // `} @else {` stays on one line: both formatters write it that way.
    'at-rule-empty-line-before': [
      'always',
      {
        ignore: ['first-nested', 'blockless-after-same-name-blockless', 'after-comment'],
        ignoreAtRules: ['else'],
        severity: 'warning',
      },
    ],
    // Neither formatter spaces `!=` and --fix cannot repair it.
    'scss/operator-no-unspaced': null,
  },
  overrides: [
    {
      files: ['*.scss', '**/*.scss'],
      rules: {
        'plugin/no-unsupported-browser-features': [
          true,
          {
            severity: 'warning',
            ignore: ['css-nesting'],
          },
        ],
      },
    },
  ],
};

/** Default export so stylelint can `extends` this package by name. @alias */
export default baseConfig;
