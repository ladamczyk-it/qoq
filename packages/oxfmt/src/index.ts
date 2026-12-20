import type { OxfmtConfig } from 'oxfmt' with { 'resolution-mode': 'import' };

const config: OxfmtConfig = {
  trailingComma: 'es5',
  printWidth: 100,
  singleQuote: true,
  sortPackageJson: false,
  sortImports: false,
};

export default config;
