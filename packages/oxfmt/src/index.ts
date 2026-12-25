const config: import('oxfmt', { with: { 'resolution-mode': 'import' } }).OxfmtConfig = {
  trailingComma: 'es5',
  printWidth: 100,
  singleQuote: true,
  sortPackageJson: false,
  sortImports: false,
};

export default config;
