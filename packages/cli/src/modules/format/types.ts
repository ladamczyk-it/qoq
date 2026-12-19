export enum EModulesPrettier {
  PRETTIER = 'qoq-prettier',
  PRETTIER_WITH_JSON_SORT = 'qoq-prettier-with-json-sort',
}

export type TFormatEngine = 'prettier' | 'oxfmt';

export const FORMAT_ENGINES: Record<
  TFormatEngine,
  { templatePackage: string; configPath: string }
> = {
  prettier: { templatePackage: '@ladamczyk/qoq-prettier', configPath: '/.prettierrc' },
  oxfmt: { templatePackage: '@ladamczyk/qoq-oxfmt', configPath: '/oxfmt.config.ts' },
};

// Read before findFormatError has rejected an unknown engine, hence the Prettier fallback.
export const getFormatConfigPath = (engine: TFormatEngine = 'prettier'): string =>
  (FORMAT_ENGINES[engine] ?? FORMAT_ENGINES.prettier).configPath;

export interface IModuleFormatConfig {
  engine: TFormatEngine;
  sources: string[];
}
