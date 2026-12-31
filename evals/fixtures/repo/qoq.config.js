export default {
  srcPath: './src',
  stats: false,
  learning: false,
  format: { engine: 'prettier' },
  knip: {
    entry: './src/index.ts',
    project: './src/**/*.ts',
  },
  lint: {
    engine: 'eslint',
    configs: [{ template: 'qoq-eslint-v9-ts', files: ['src/**/*.ts'], ignores: ['**/*.spec.ts'] }],
  },
};
