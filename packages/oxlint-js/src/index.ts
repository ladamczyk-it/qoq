import { createRequire } from 'module';

import { getPackageInfo } from '@ladamczyk/qoq-utils';

import type { OxlintConfig } from 'oxlint';

const req = createRequire(import.meta.url);
export const getNoRestrictedImportsPaths = (): Array<{
  name: string;
  importNames?: string[];
  message: string;
}> => {
  const paths: Array<{ name: string; importNames?: string[]; message: string }> = [];
  try {
    getPackageInfo('lodash');
    const message =
      "Please use 'es-toolkit/compat' >= 1.39.3 instead, it's smaller and faster + supports tree shaking by default.";
    paths.push({ name: 'lodash', message }, { name: 'lodash/fp', message });
  } catch {
    // lodash not installed
  }
  try {
    getPackageInfo('es-toolkit');
    paths.push({
      name: 'es-toolkit/compat',
      importNames: ['isEqual'],
      message: "Please use 'react-fast-compare' since it's a lot faster.",
    });
  } catch {
    // es-toolkit not installed
  }
  return paths;
};
export const getNoRestrictedImportsRule = (): [
  'warn',
  {
    paths: Array<{ name: string; importNames?: string[]; message: string }>;
    patterns: Array<{ group: string[]; message: string }>;
  },
] => [
  'warn',
  {
    paths: getNoRestrictedImportsPaths(),
    patterns: [
      {
        group: ['../../*'],
        message: 'Maximum one level back for relative imports, please use path aliases.',
      },
    ],
  },
];

export const OXLINT_ANALYZED_VERSION = '1.100.0';
export const OXLINT_RELEASE_URL = 'https://github.com/oxc-project/oxc/releases/tag/oxlint_v1.100.0';

export const rules = {
  'eslint/constructor-super': 'error',
  'eslint/curly': ['warn', 'all'],
  'eslint/eqeqeq': 'warn',
  'eslint/for-direction': 'error',
  'eslint/getter-return': 'error',
  'eslint/max-lines': ['warn', { max: 600, skipBlankLines: true, skipComments: true }],
  'eslint/max-lines-per-function': ['warn', { max: 200, skipBlankLines: true, skipComments: true }],
  'eslint/no-alert': 'warn',
  'eslint/no-async-promise-executor': 'error',
  'eslint/no-case-declarations': 'error',
  'eslint/no-class-assign': 'error',
  'eslint/no-compare-neg-zero': 'error',
  'eslint/no-cond-assign': 'error',
  'eslint/no-console': ['warn', { allow: ['error', 'warn', 'time', 'timeEnd'] }],
  'eslint/no-const-assign': 'error',
  'eslint/no-constant-binary-expression': 'error',
  'eslint/no-constant-condition': 'error',
  'eslint/no-control-regex': 'error',
  'eslint/no-debugger': 'warn',
  'eslint/no-delete-var': 'error',
  'eslint/no-dupe-class-members': 'error',
  'eslint/no-dupe-else-if': 'error',
  'eslint/no-dupe-keys': 'error',
  'eslint/no-duplicate-case': 'error',
  'eslint/no-else-return': 'warn',
  'eslint/no-empty': 'error',
  'eslint/no-empty-character-class': 'error',
  'eslint/no-empty-function': 'warn',
  'eslint/no-empty-pattern': 'error',
  'eslint/no-empty-static-block': 'error',
  'eslint/no-eval': 'warn',
  'eslint/no-ex-assign': 'error',
  'eslint/no-extra-boolean-cast': 'error',
  'eslint/no-fallthrough': 'error',
  'eslint/no-func-assign': 'error',
  'eslint/no-global-assign': 'error',
  'eslint/no-import-assign': 'error',
  'eslint/no-invalid-regexp': 'error',
  'eslint/no-irregular-whitespace': 'error',
  'eslint/no-loss-of-precision': 'error',
  'eslint/no-misleading-character-class': 'error',
  'eslint/no-new': 'warn',
  'eslint/no-new-func': 'warn',
  'eslint/no-new-native-nonconstructor': 'error',
  'eslint/no-new-wrappers': 'warn',
  'eslint/no-nonoctal-decimal-escape': 'error',
  'eslint/no-obj-calls': 'error',
  'eslint/no-param-reassign': ['warn', { props: false }],
  'eslint/no-promise-executor-return': 'warn',
  'eslint/no-prototype-builtins': 'error',
  'eslint/no-redeclare': 'error',
  'eslint/no-regex-spaces': 'error',
  'eslint/no-return-assign': 'warn',
  'eslint/no-self-assign': 'error',
  'eslint/no-setter-return': 'error',
  'eslint/no-shadow-restricted-names': 'error',
  'eslint/no-sparse-arrays': 'error',
  'eslint/no-this-before-super': 'error',
  'eslint/no-unassigned-vars': 'warn',
  'eslint/no-undef': 'error',
  'eslint/no-unexpected-multiline': 'error',
  'eslint/no-unreachable': 'error',
  'eslint/no-unreachable-loop': 'warn',
  'eslint/no-unsafe-finally': 'error',
  'eslint/no-unsafe-negation': 'error',
  'eslint/no-unsafe-optional-chaining': 'error',
  'eslint/no-unused-expressions': 'warn',
  'eslint/no-unused-labels': 'error',
  'eslint/no-unused-private-class-members': 'error',
  'eslint/no-unused-vars': 'error',
  'eslint/no-useless-assignment': 'warn',
  'eslint/no-useless-backreference': 'error',
  'eslint/no-useless-call': 'warn',
  'eslint/no-useless-catch': 'error',
  'eslint/no-useless-constructor': 'warn',
  'eslint/no-useless-escape': 'error',
  'eslint/no-useless-return': 'warn',
  'eslint/no-var': 'warn',
  'eslint/no-with': 'error',
  'eslint/prefer-const': 'warn',
  'eslint/prefer-destructuring': 'warn',
  'eslint/prefer-rest-params': 'warn',
  'eslint/prefer-template': 'warn',
  'eslint/preserve-caught-error': 'error',
  'eslint/require-await': 'warn',
  'eslint/require-yield': 'error',
  'eslint/use-isnan': 'error',
  'eslint/valid-typeof': 'error',
  'import/default': 'error',
  'import/export': 'error',
  'import/named': 'error',
  'import/namespace': 'error',
  'import/no-cycle': ['warn', { ignoreExternal: true }],
  'import/no-duplicates': 'warn',
  'import/no-empty-named-blocks': 'warn',
  'import/no-mutable-exports': 'warn',
  'import/no-named-as-default': 'warn',
  'import/no-named-as-default-member': 'warn',
  'import/no-named-default': 'warn',
  'import/no-self-import': 'warn',
  'sonarjs/anchor-precedence': 'error',
  'sonarjs/argument-type': 'error',
  'sonarjs/array-callback-without-return': 'error',
  'sonarjs/assertions-in-test-cases': 'error',
  'sonarjs/avoid-mutating-nested-properties-of-shallow-clones': 'error',
  'sonarjs/bitwise-operators': 'error',
  'sonarjs/block-scoped-var': 'error',
  'sonarjs/bool-param-default': 'warn',
  'sonarjs/class-name': 'error',
  'sonarjs/cognitive-complexity': 'error',
  'sonarjs/comma-or-logical-or-case': 'error',
  'sonarjs/concise-regex': 'error',
  'sonarjs/constructor-for-side-effects': 'error',
  'sonarjs/content-length': 'error',
  'sonarjs/different-types-comparison': 'error',
  'sonarjs/duplicates-in-character-class': 'error',
  'sonarjs/dynamically-constructed-templates': 'error',
  'sonarjs/empty-string-repetition': 'error',
  'sonarjs/existing-groups': 'error',
  'sonarjs/explicit-test-skip': 'error',
  'sonarjs/fixme-tag': 'error',
  'sonarjs/for-loop-increment-sign': 'error',
  'sonarjs/function-inside-loop': 'error',
  'sonarjs/function-return-type': 'error',
  'sonarjs/future-reserved-words': 'error',
  'sonarjs/generator-without-yield': 'error',
  'sonarjs/hardcoded-secret-signatures': 'error',
  'sonarjs/in-operator-type-error': 'error',
  'sonarjs/inconsistent-function-call': 'error',
  'sonarjs/index-of-compare-to-positive-number': 'error',
  'sonarjs/label-position': 'error',
  'sonarjs/links-identical-texts-different-targets': 'error',
  'sonarjs/max-switch-cases': 'error',
  'sonarjs/memoize-cache-key': 'error',
  'sonarjs/misplaced-loop-counter': 'error',
  'sonarjs/new-operator-misuse': 'error',
  'sonarjs/no-all-duplicated-branches': 'error',
  'sonarjs/no-array-delete': 'error',
  'sonarjs/no-associative-arrays': 'error',
  'sonarjs/no-async-constructor': 'error',
  'sonarjs/no-built-in-override': 'warn',
  'sonarjs/no-case-label-in-switch': 'error',
  'sonarjs/no-collection-size-mischeck': 'error',
  'sonarjs/no-debounce-throttle-in-render': 'error',
  'sonarjs/no-debug-commands-in-ui-tests': 'error',
  'sonarjs/no-default-utility-imports': 'error',
  'sonarjs/no-duplicate-in-composite': 'error',
  'sonarjs/no-duplicate-parameterized-test-case': 'error',
  'sonarjs/no-duplicated-branches': 'error',
  'sonarjs/no-element-overwrite': 'error',
  'sonarjs/no-empty-after-reluctant': 'error',
  'sonarjs/no-empty-alternatives': 'error',
  'sonarjs/no-empty-collection': 'error',
  'sonarjs/no-empty-group': 'error',
  'sonarjs/no-empty-parameterized-test-dataset': 'error',
  'sonarjs/no-equals-in-for-termination': 'error',
  'sonarjs/no-extra-arguments': 'error',
  'sonarjs/no-fixed-wait-in-tests': 'error',
  'sonarjs/no-floating-point-equality': 'error',
  'sonarjs/no-global-this': 'error',
  'sonarjs/no-globals-shadowing': 'error',
  'sonarjs/no-gratuitous-expressions': 'error',
  'sonarjs/no-hardcoded-ip': 'error',
  'sonarjs/no-hardcoded-passwords': 'error',
  'sonarjs/no-hardcoded-secrets': 'error',
  'sonarjs/no-identical-conditions': 'error',
  'sonarjs/no-identical-expressions': 'error',
  'sonarjs/no-identical-functions': 'error',
  'sonarjs/no-ignored-exceptions': 'error',
  'sonarjs/no-ignored-return': 'error',
  'sonarjs/no-implicit-global': 'error',
  'sonarjs/no-in-misuse': 'error',
  'sonarjs/no-internal-api-use': 'error',
  'sonarjs/no-interpolation-in-inline-snapshots': 'error',
  'sonarjs/no-invariant-returns': 'error',
  'sonarjs/no-inverted-boolean-check': 'error',
  'sonarjs/no-labels': 'error',
  'sonarjs/no-literal-call': 'error',
  'sonarjs/no-mutate-reactive-state-in-updated-hook': 'error',
  'sonarjs/no-nested-assignment': 'error',
  'sonarjs/no-nested-conditional': 'error',
  'sonarjs/no-nested-template-literals': 'error',
  'sonarjs/no-primitive-wrappers': 'error',
  'sonarjs/no-redundant-assignments': 'error',
  'sonarjs/no-redundant-boolean': 'error',
  'sonarjs/no-selector-parameter': 'error',
  'sonarjs/no-small-switch': 'error',
  'sonarjs/no-try-promise': 'error',
  'sonarjs/no-undefined-argument': 'error',
  'sonarjs/no-unenclosed-multiline-block': 'error',
  'sonarjs/no-unthrown-error': 'error',
  'sonarjs/no-unused-collection': 'error',
  'sonarjs/no-use-of-empty-return-value': 'error',
  'sonarjs/no-useless-increment': 'error',
  'sonarjs/no-useless-intersection': 'error',
  'sonarjs/no-vue-class-component': 'error',
  'sonarjs/no-vue-mixins': 'error',
  'sonarjs/non-existent-operator': 'error',
  'sonarjs/null-dereference': 'error',
  'sonarjs/prefer-cypress-should': 'error',
  'sonarjs/prefer-default-last': 'error',
  'sonarjs/prefer-immediate-return': 'warn',
  'sonarjs/prefer-native-axios-alternative': 'error',
  'sonarjs/prefer-native-jquery-alternative': 'error',
  'sonarjs/prefer-native-lodash-alternative': 'error',
  'sonarjs/prefer-promise-shorthand': 'error',
  'sonarjs/prefer-regexp-exec': 'error',
  'sonarjs/prefer-single-boolean-return': 'error',
  'sonarjs/prefer-type-guard': 'error',
  'sonarjs/prefer-while': 'error',
  'sonarjs/pseudo-random': 'error',
  'sonarjs/public-static-readonly': 'error',
  'sonarjs/reduce-initial-value': 'error',
  'sonarjs/redundant-type-aliases': 'error',
  'sonarjs/regex-complexity': 'error',
  'sonarjs/single-char-in-character-classes': 'error',
  'sonarjs/single-character-alternation': 'error',
  'sonarjs/slow-regex': 'error',
  'sonarjs/stateful-regex': 'error',
  'sonarjs/super-linear-regex': 'error',
  'sonarjs/synchronous-exception-assertions': 'error',
  'sonarjs/synchronous-suite-callback': 'error',
  'sonarjs/testing-library-prefer-query-by-disappearance': 'error',
  'sonarjs/testing-library-query-assertion': 'error',
  'sonarjs/unused-import': 'error',
  'sonarjs/unused-named-groups': 'error',
  'sonarjs/updated-const-var': 'error',
  'sonarjs/use-type-alias': 'error',
  'sonarjs/vitest-mock-at-module-scope': 'error',
  'sonarjs/void-use': 'error',
  'eslint/no-restricted-imports': getNoRestrictedImportsRule(),
} satisfies NonNullable<OxlintConfig['rules']>;

export const layer: OxlintConfig = {
  categories: { correctness: 'off' },
  plugins: ['eslint', 'import'],
  jsPlugins: [req.resolve('eslint-plugin-sonarjs')],
  env: { node: true },
  options: { reportUnusedDisableDirectives: 'warn', respectEslintDisableDirectives: true },
  rules,
};

const uniqueOf = <T>(lists: (T[] | null | undefined)[]): T[] => [
  ...new Set(lists.flatMap((list) => list ?? [])),
];

/**
 * Flattens layers into one config, a later layer winning per rule. Oxlint overrides have no
 * `extends`, so a preset has to arrive already merged to be scoped to some `files`.
 */
export const mergeLayers = (...layers: OxlintConfig[]): OxlintConfig => ({
  categories: { correctness: 'off' },
  plugins: uniqueOf(layers.map(({ plugins }) => plugins)),
  jsPlugins: uniqueOf(layers.map(({ jsPlugins }) => jsPlugins)),
  env: Object.assign({}, ...layers.map(({ env }) => env)),
  settings: Object.assign({}, ...layers.map(({ settings }) => settings)),
  options: Object.assign({}, ...layers.map(({ options }) => options)),
  rules: Object.assign({}, ...layers.map(({ rules: layerRules }) => layerRules)),
});

export const TEST_SONARJS_RULES = {
  'sonarjs/assertions-in-tests': 'off',
  'sonarjs/async-test-assertions': 'error',
  'sonarjs/chai-determinate-assertion': 'off',
  'sonarjs/disabled-timeout': 'off',
  'sonarjs/hooks-before-test-cases': 'error',
  'sonarjs/inverted-assertion-arguments': 'error',
  'sonarjs/no-code-after-done': 'error',
  'sonarjs/no-duplicate-test-title': 'off',
  'sonarjs/no-empty-test-title': 'off',
  'sonarjs/no-exclusive-tests': 'off',
  'sonarjs/no-forced-browser-interaction': 'error',
  'sonarjs/no-incompatible-assertion-types': 'off',
  'sonarjs/no-incomplete-assertions': 'error',
  'sonarjs/no-same-argument-assert': 'off',
  'sonarjs/no-skipped-tests': 'off',
  'sonarjs/no-trivial-assertions': 'error',
  'sonarjs/parameterized-tests': 'error',
  'sonarjs/prefer-specific-assertions': 'error',
  'sonarjs/stable-tests': 'error',
  'sonarjs/test-check-exception': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const TESTING_LIBRARY_RULES = {
  'testing-library/await-async-events': 'error',
  'testing-library/await-async-queries': 'error',
  'testing-library/await-async-utils': 'error',
  'testing-library/no-await-sync-events': 'error',
  'testing-library/no-await-sync-queries': 'error',
  'testing-library/no-container': 'off',
  'testing-library/no-debugging-utils': 'warn',
  'testing-library/no-dom-import': 'error',
  'testing-library/no-global-regexp-flag-in-query': 'error',
  'testing-library/no-manual-cleanup': 'error',
  'testing-library/no-node-access': 'off',
  'testing-library/no-promise-in-fire-event': 'error',
  'testing-library/no-render-in-lifecycle': 'error',
  'testing-library/no-unnecessary-act': 'error',
  'testing-library/no-wait-for-multiple-assertions': 'error',
  'testing-library/no-wait-for-side-effects': 'error',
  'testing-library/no-wait-for-snapshot': 'error',
  'testing-library/prefer-find-by': 'error',
  'testing-library/prefer-presence-queries': 'off',
  'testing-library/prefer-query-by-disappearance': 'error',
  'testing-library/prefer-screen-queries': 'off',
  'testing-library/prefer-user-event': 'warn',
  'testing-library/render-result-naming-convention': 'error',
} satisfies NonNullable<OxlintConfig['rules']>;

export const createTestingLibraryPreset = (
  parentLayer: OxlintConfig,
  pluginPath: string
): { layer: OxlintConfig; configs: { base: OxlintConfig } } => {
  const rtlLayer: OxlintConfig = {
    plugins: [],
    jsPlugins: [pluginPath],
    rules: TESTING_LIBRARY_RULES,
  };

  return {
    layer: rtlLayer,
    configs: {
      base: mergeLayers(layer, parentLayer, rtlLayer),
    },
  };
};

export const configs: { base: OxlintConfig } = {
  base: mergeLayers(layer),
};
