export enum EModulesPrettier {
  PRETTIER = 'qoq-prettier',
  PRETTIER_WITH_JSON_SORT = 'qoq-prettier-with-json-sort',
}

export type TFormatEngine = 'prettier';

export const FORMAT_ENGINES: Record<
  TFormatEngine,
  { templatePackage: string; configPath: string }
> = {
  prettier: { templatePackage: '@ladamczyk/qoq-prettier', configPath: '/.prettierrc' },
};

export interface IModuleFormatConfig {
  engine?: TFormatEngine;
  sources: string[];
}
