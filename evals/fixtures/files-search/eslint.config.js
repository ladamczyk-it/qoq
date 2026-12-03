export default [
  {
    files: ['src/**/*.spec.ts'],
    rules: { 'max-lines': ['error', { max: 50, skipBlankLines: true, skipComments: true }] },
  },
];
