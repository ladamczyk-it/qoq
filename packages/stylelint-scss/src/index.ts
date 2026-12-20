import { baseConfig as baseCssConfig, StylelintConfig } from '@ladamczyk/qoq-stylelint-css';

export const baseConfig: StylelintConfig = {
  ...baseCssConfig,
  extends: ['stylelint-config-standard-scss', 'stylelint-config-clean-order'],
  rules: {
    ...baseCssConfig.rules,
    'scss/dollar-variable-empty-line-before': null,
    'scss/double-slash-comment-empty-line-before': null,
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
