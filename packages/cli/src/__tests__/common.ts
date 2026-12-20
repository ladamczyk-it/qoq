import { EConfigType } from '../helpers/types.ts';
import { IModulesConfig } from '../modules/types.ts';

export const dummyModulesConfig: IModulesConfig = {
  srcPath: '',
  configType: EConfigType.ESM,
  modules: {},
  configPaths: {
    lint: './eslint.config.js',
    format: './.prettierrc',
    stylelint: './stylelint.config.js',
  },
};
