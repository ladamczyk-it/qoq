export interface IArgs {
  json: boolean;
  legacy: boolean;
  legacyConfig: string | undefined;
  quiet: boolean;
}

export const parseArgs = (argv: string[]): IArgs => {
  const configAt = argv.indexOf('--legacy-config');

  return {
    json: argv.includes('--json'),
    legacy: argv.includes('--legacy'),
    legacyConfig: configAt === -1 ? undefined : argv[configAt + 1],
    quiet: argv.includes('--quiet'),
  };
};
