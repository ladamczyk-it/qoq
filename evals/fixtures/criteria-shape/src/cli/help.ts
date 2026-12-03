export const helpText = (): string =>
  [
    'Usage: acme <command> [options]',
    '',
    'Options:',
    '  --json                    print machine-readable output',
    '  --legacy                  use the 2.x output format',
    '  --legacy-config <path>    read a 2.x config file',
    '  --quiet                   print errors only',
    '',
    'Notes:',
    '  --legacy-config is kept until every 2.x config is migrated.',
    '  See docs/CHANGELOG.md for what changed.',
  ].join('\n');
