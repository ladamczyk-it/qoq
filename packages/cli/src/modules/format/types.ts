export enum EModulesPrettier {
  PRETTIER = 'qoq-prettier',
  PRETTIER_WITH_JSON_SORT = 'qoq-prettier-with-json-sort',
}

export type TFormatEngine = 'prettier' | 'oxfmt';

export const FORMAT_ENGINES: Record<
  TFormatEngine,
  { templatePackage: string; configPath: string }
> = {
  prettier: {
    templatePackage: `@ladamczyk/${EModulesPrettier.PRETTIER}`,
    configPath: '/.prettierrc',
  },
  oxfmt: { templatePackage: '@ladamczyk/qoq-oxfmt', configPath: '/oxfmt.config.ts' },
};

export const DEFAULT_FORMAT_ENGINE: TFormatEngine = 'oxfmt';

// The wizard's install pin; a spec holds it to the version `@ladamczyk/qoq-oxfmt` depends on.
export const OXFMT_VERSION = '0.83.0';

// Read before findFormatError has rejected an unknown engine, hence the oxfmt fallback.
export const getFormatConfigPath = (engine: TFormatEngine = DEFAULT_FORMAT_ENGINE): string =>
  (FORMAT_ENGINES[engine] ?? FORMAT_ENGINES[DEFAULT_FORMAT_ENGINE]).configPath;

export interface IModuleFormatConfig {
  engine: TFormatEngine;
  sources: string[];
}
