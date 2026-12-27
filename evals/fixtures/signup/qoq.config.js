export default {
  srcPath: './src',
  stats: false,
  format: { engine: 'prettier' },
  lint: {
    engine: 'eslint',
    configs: [{ template: 'qoq-eslint-v9-ts', files: ['src/**/*.ts'], ignores: ['**/*.test.ts'] }],
  },
};
